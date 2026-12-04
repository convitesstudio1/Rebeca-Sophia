export function bootPuzzle({ overlay, art, colorImage, maskCanvas, effectsCanvas, skipButton, onComplete }) {
  if (!overlay || !art || !colorImage || !maskCanvas || !effectsCanvas) {
    onComplete?.();
    return;
  }

  let maskContext = null;
  let effectsContext = null;
  let maskReady = false;
  let touches = 0;
  let dragging = false;
  let completed = false;
  let dragDistance = 0;
  let currentPath = null;
  let erasePaths = [];
  let particles = [];
  let particleFrame = 0;
  let lastFrame = 0;
  let lastPoint = null;
  let activePointer = null;
  let idleTimer = null;
  let holdTimer = null;
  let lastCoverageCheck = 0;
  let originalMask = null;
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const probe = document.createElement("canvas");
  probe.width = 52;
  probe.height = 68;
  const probeContext = probe.getContext("2d", { willReadFrequently: true });
  const hint = art.querySelector(".puzzle-hint");

  function resetIdle() {
    window.clearTimeout(idleTimer);
    hint?.classList.remove("visible");
    if (!completed) idleTimer = window.setTimeout(() => hint?.classList.add("visible"), 3000);
  }

  function readMask() {
    probeContext.clearRect(0, 0, probe.width, probe.height);
    probeContext.drawImage(maskCanvas, 0, 0, probe.width, probe.height);
    return probeContext.getImageData(0, 0, probe.width, probe.height).data;
  }

  function checkCoverage(force = false) {
    if (!originalMask || completed || (!force && performance.now() - lastCoverageCheck < 180)) return;
    lastCoverageCheck = performance.now();
    const current = readMask();
    let total = 0;
    let remaining = 0;
    for (let i = 3; i < originalMask.length; i += 4) {
      total += originalMask[i];
      remaining += Math.min(originalMask[i], current[i]);
    }
    if (total && 1 - remaining / total >= .76) complete();
  }

  function pointFromEvent(event) {
    const rect = maskCanvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(rect.width, event.clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, event.clientY - rect.top))
    };
  }

  function eraseSegment(from, to) {
    if (!maskContext) return;
    const rect = maskCanvas.getBoundingClientRect();
    const brush = Math.min(142, Math.max(88, rect.width * .32));
    maskContext.save();
    maskContext.globalCompositeOperation = "destination-out";
    maskContext.lineCap = "round";
    maskContext.lineJoin = "round";
    maskContext.lineWidth = brush;
    if (from) {
      maskContext.beginPath();
      maskContext.moveTo(from.x, from.y);
      maskContext.lineTo(to.x, to.y);
      maskContext.stroke();
    }
    maskContext.beginPath();
    maskContext.arc(to.x, to.y, brush / 2, 0, Math.PI * 2);
    maskContext.fill();
    maskContext.restore();
  }

  function redraw() {
    if (!colorImage.complete || !colorImage.naturalWidth) return;
    const rect = art.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);

    [maskCanvas, effectsCanvas].forEach((canvas) => {
      canvas.width = Math.round(rect.width * ratio);
      canvas.height = Math.round(rect.height * ratio);
      const context = canvas.getContext("2d");
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, rect.width, rect.height);
    });

    maskContext = maskCanvas.getContext("2d");
    effectsContext = effectsCanvas.getContext("2d");
    maskContext.save();
    maskContext.globalCompositeOperation = "source-over";
    maskContext.filter = "grayscale(1) saturate(.2) contrast(.92)";
    maskContext.drawImage(colorImage, 0, 0, rect.width, rect.height);
    maskContext.restore();
    originalMask = readMask();

    erasePaths.forEach((path) => {
      const points = path.map((point) => ({ x: point.x * rect.width, y: point.y * rect.height }));
      if (!points.length) return;
      eraseSegment(null, points[0]);
      for (let index = 1; index < points.length; index += 1) eraseSegment(points[index - 1], points[index]);
    });
    maskReady = true;
  }

  function animateSparkles(timestamp) {
    if (!effectsContext || reducedMotion) { particleFrame = 0; return; }
    const rect = art.getBoundingClientRect();
    const delta = lastFrame ? Math.min(40, timestamp - lastFrame) : 16;
    lastFrame = timestamp;
    effectsContext.clearRect(0, 0, rect.width, rect.height);
    particles = particles.filter((particle) => {
      particle.age += delta;
      if (particle.age >= particle.life) return false;
      const seconds = delta / 1000;
      particle.x += particle.vx * seconds;
      particle.y += particle.vy * seconds;
      particle.vx *= .985;
      particle.vy = particle.vy * .985 + 18 * seconds;
      particle.rotation += particle.spin * seconds;
      const progress = particle.age / particle.life;
      const size = particle.size * (.65 + Math.sin(progress * Math.PI) * .45);
      effectsContext.save();
      effectsContext.translate(particle.x, particle.y);
      effectsContext.rotate(particle.rotation);
      effectsContext.globalAlpha = Math.sin(Math.PI * progress) * (1 - progress * .25);
      effectsContext.fillStyle = particle.color;
      effectsContext.beginPath();
      effectsContext.moveTo(0, -size * 2);
      effectsContext.lineTo(size * .48, -size * .48);
      effectsContext.lineTo(size * 2, 0);
      effectsContext.lineTo(size * .48, size * .48);
      effectsContext.lineTo(0, size * 2);
      effectsContext.lineTo(-size * .48, size * .48);
      effectsContext.lineTo(-size * 2, 0);
      effectsContext.lineTo(-size * .48, -size * .48);
      effectsContext.closePath();
      effectsContext.fill();
      effectsContext.restore();
      return true;
    });
    if (particles.length) particleFrame = requestAnimationFrame(animateSparkles);
    else {
      particleFrame = 0;
      lastFrame = 0;
      effectsContext.clearRect(0, 0, rect.width, rect.height);
    }
  }

  function sparkle(x, y, count = 5, celebration = false) {
    if (reducedMotion) return;
    const colors = ["#fff8df", "#f6d28b", "#fff", "#f4c5d4", "#d9b8e8"];
    for (let index = 0; index < count; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = celebration ? 28 + Math.random() * 105 : 18 + Math.random() * 58;
      particles.push({
        x: x + (Math.random() - .5) * 14,
        y: y + (Math.random() - .5) * 14,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (celebration ? 22 : 8),
        life: celebration ? 950 + Math.random() * 600 : 500 + Math.random() * 400,
        age: 0,
        size: celebration ? 3 + Math.random() * 5 : 2 + Math.random() * 4,
        rotation: Math.random() * Math.PI,
        spin: (Math.random() - .5) * 5,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }
    if (particles.length > 140) particles.splice(0, particles.length - 140);
    if (!particleFrame) {
      lastFrame = 0;
      particleFrame = requestAnimationFrame(animateSparkles);
    }
  }

  function complete() {
    if (completed) return;
    completed = true;
    window.clearTimeout(idleTimer);
    window.clearTimeout(holdTimer);
    hint?.classList.remove("visible");
    dragging = false;
    if (maskContext) {
      const rect = art.getBoundingClientRect();
      maskContext.clearRect(0, 0, rect.width, rect.height);
    }
    art.classList.add("is-completing");
    maskCanvas.style.pointerEvents = "none";
    const rect = art.getBoundingClientRect();
    for (let index = 0; index < 90; index += 1) sparkle(Math.random() * rect.width, Math.random() * rect.height, 1, true);
    window.setTimeout(() => {
      overlay.classList.add("is-leaving");
      window.setTimeout(() => {
        overlay.hidden = true;
        overlay.classList.remove("is-leaving");
        onComplete?.();
      }, 560);
    }, 760);
  }

  function endStroke(event) {
    if (!dragging || event.pointerId !== activePointer) return;
    window.clearTimeout(holdTimer);
    dragging = false;
    activePointer = null;
    currentPath = null;
    lastPoint = null;
    resetIdle();
    checkCoverage(true);
  }

  colorImage.addEventListener("load", redraw, { once: true });
  colorImage.addEventListener("error", () => {
    console.error("Não foi possível carregar a arte do convite.");
    overlay.hidden = true;
    onComplete?.();
  }, { once: true });
  if (colorImage.complete && colorImage.naturalWidth) redraw();
  window.addEventListener("resize", redraw, { passive: true });

  skipButton?.addEventListener("click", complete);
  maskCanvas.addEventListener("pointerdown", (event) => {
    if (completed) return;
    event.preventDefault();
    resetIdle();
    if (!maskReady || dragging) return;
    activePointer = event.pointerId;
    touches += 1;
    dragging = true;
    window.clearTimeout(holdTimer);
    holdTimer = window.setTimeout(() => {
      if (dragging && dragDistance >= 20) complete();
    }, 5000);
    dragDistance = 0;
    lastPoint = pointFromEvent(event);
    currentPath = [{ x: lastPoint.x / art.clientWidth, y: lastPoint.y / art.clientHeight }];
    erasePaths.push(currentPath);
    eraseSegment(null, lastPoint);
    sparkle(lastPoint.x, lastPoint.y, 10);
    checkCoverage(true);
    if (touches >= 3) complete();
    try { maskCanvas.setPointerCapture(event.pointerId); } catch { /* captura não disponível */ }
  });

  maskCanvas.addEventListener("pointermove", (event) => {
    if (!dragging || completed || event.pointerId !== activePointer) return;
    event.preventDefault();
    resetIdle();
    const point = pointFromEvent(event);
    const distance = Math.hypot(point.x - lastPoint.x, point.y - lastPoint.y);
    if (distance < 2) return;
    eraseSegment(lastPoint, point);
    dragDistance += distance;
    currentPath.push({ x: point.x / art.clientWidth, y: point.y / art.clientHeight });
    sparkle(point.x, point.y, distance > 18 ? 5 : 2);
    lastPoint = point;
    checkCoverage();
  });

  maskCanvas.addEventListener("pointerup", endStroke);
  maskCanvas.addEventListener("pointercancel", endStroke);
  maskCanvas.addEventListener("lostpointercapture", endStroke);
  resetIdle();
}
