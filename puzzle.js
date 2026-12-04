export function bootPuzzle({ overlay, art, maskCanvas, effectsCanvas, transitionOverlay, startMusic, playTransition, revealVideo }) {
  if (!overlay || !art || !maskCanvas || !effectsCanvas) return;
  let maskImage = null;
  let maskContext = null;
  let effectsContext = null;
  let maskReady = false;
  let touches = 0;
  let dragging = false;
  let completed = false;
  let dragStartedAt = 0;
  let dragDistance = 0;
  let currentPath = null;
  let erasePaths = [];
  let particles = [];
  let particleFrame = 0;
  let lastFrame = 0;
  let lastPoint = null;
  let idleTimer, holdTimer, activePointer = null, lastCoverageCheck = 0;
  let originalMask = null;
  const probe = document.createElement('canvas');
  probe.width = 64; probe.height = 70;
  const probeContext = probe.getContext('2d', {willReadFrequently:true});
  const hint = document.createElement('div');
  hint.className = 'puzzle-hint'; hint.textContent = 'Toque na imagem';
  hint.setAttribute('aria-live','polite'); art.append(hint);
  function resetIdle() {
    clearTimeout(idleTimer); hint.classList.remove('visible');
    if (!completed) idleTimer = setTimeout(() => { if (!completed) hint.classList.add('visible'); },3000);
  }
  function readMask() {
    probeContext.clearRect(0,0,64,70); probeContext.drawImage(maskCanvas,0,0,64,70);
    return probeContext.getImageData(0,0,64,70).data;
  }
  function checkCoverage(force = false) {
    if (!originalMask || completed || (!force && performance.now()-lastCoverageCheck < 180)) return;
    lastCoverageCheck = performance.now();
    const current = readMask(); let total = 0, remaining = 0;
    for(let i=3;i<originalMask.length;i+=4){total += originalMask[i]; remaining += Math.min(originalMask[i],current[i]);}
    if(total && 1-remaining/total >= .78) complete();
  }

  function pointFromEvent(event) {
    const rect = maskCanvas.getBoundingClientRect();
    return { x: Math.max(0, Math.min(rect.width, event.clientX - rect.left)), y: Math.max(0, Math.min(rect.height, event.clientY - rect.top)) };
  }

  function eraseSegment(from, to) {
    if (!maskContext) return;
    const rect = maskCanvas.getBoundingClientRect();
    const brush = Math.min(178, Math.max(132, rect.width * 0.42));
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
    if (!maskImage?.complete) return;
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
    maskContext.globalCompositeOperation = "source-over";
    maskContext.drawImage(maskImage, 0, 0, rect.width, rect.height);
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
    if (!effectsContext) { particleFrame = 0; return; }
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
      particle.vx *= 0.985;
      particle.vy = particle.vy * 0.985 + 20 * seconds;
      particle.rotation += particle.spin * seconds;
      const progress = particle.age / particle.life;
      const size = particle.size * (0.65 + Math.sin(progress * Math.PI) * 0.45);
      effectsContext.save();
      effectsContext.translate(particle.x, particle.y);
      effectsContext.rotate(particle.rotation);
      effectsContext.globalAlpha = Math.sin(Math.PI * progress) * (1 - progress * 0.25);
      effectsContext.shadowColor = particle.color;
      effectsContext.shadowBlur = 12;
      effectsContext.fillStyle = particle.color;
      effectsContext.beginPath();
      effectsContext.moveTo(0, -size * 2.1);
      effectsContext.lineTo(size * 0.48, -size * 0.48);
      effectsContext.lineTo(size * 2.1, 0);
      effectsContext.lineTo(size * 0.48, size * 0.48);
      effectsContext.lineTo(0, size * 2.1);
      effectsContext.lineTo(-size * 0.48, size * 0.48);
      effectsContext.lineTo(-size * 2.1, 0);
      effectsContext.lineTo(-size * 0.48, -size * 0.48);
      effectsContext.closePath();
      effectsContext.fill();
      effectsContext.restore();
      return true;
    });
    if (particles.length) particleFrame = requestAnimationFrame(animateSparkles);
    else { particleFrame = 0; lastFrame = 0; effectsContext.clearRect(0, 0, rect.width, rect.height); }
  }

  function sparkle(x, y, count = 5, celebration = false) {
    const colors = ["#fff8df", "#f6d28b", "#fff", "#f4c5d4", "#e9b8c5"];
    for (let index = 0; index < count; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = celebration ? 28 + Math.random() * 115 : 18 + Math.random() * 58;
      particles.push({
        x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - (celebration ? 22 : 8),
        life: celebration ? 1050 + Math.random() * 700 : 520 + Math.random() * 430,
        age: 0, size: celebration ? 3 + Math.random() * 5 : 2 + Math.random() * 4,
        rotation: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 5,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }
    if (!particleFrame) { lastFrame = 0; particleFrame = requestAnimationFrame(animateSparkles); }
  }

  function complete() {
    if (completed) return;
    completed = true;
    clearTimeout(idleTimer); clearTimeout(holdTimer); hint.classList.remove('visible');
    dragging = false;
    if (maskContext) maskContext.clearRect(0,0,maskCanvas.width,maskCanvas.height);
    art.classList.add("is-completing");
    maskCanvas.style.pointerEvents = "none";
    const rect = art.getBoundingClientRect();
    for (let index = 0; index < 110; index += 1) sparkle(Math.random() * rect.width, Math.random() * rect.height, 1, true);
    window.setTimeout(() => {
      overlay.classList.add("is-leaving");
      playTransition(() => {
        overlay.hidden = true;
        overlay.classList.remove("is-active", "is-leaving");
        revealVideo();
      }, { withCarriage: false });
    }, 1250);
  }

  maskImage = new Image();
  maskImage.onload = redraw;
  maskImage.onerror = () => console.error("Não foi possível carregar a silhueta do puzzle.");
  maskImage.src = "./assets/puzzle/preto-e-branco.webp";
  window.addEventListener("resize", redraw);

  // Touchstart is a trusted gesture on mobile, even before the finger moves.
  maskCanvas.addEventListener('touchstart', () => { if (!completed) { startMusic(); resetIdle(); } }, {passive:true});
  maskCanvas.addEventListener('touchend', () => { if (!completed) startMusic(); }, {passive:true});
  resetIdle();
  maskCanvas.addEventListener("pointerdown", (event) => {
    if (completed) return;
    event.preventDefault();
    startMusic(); resetIdle();
    if (!maskReady || dragging) return;
    activePointer = event.pointerId;
    touches += 1;
    dragging = true;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => { if (dragging && dragDistance >= 20) complete(); }, 5000);
    dragStartedAt = performance.now();
    dragDistance = 0;
    lastPoint = pointFromEvent(event);
    currentPath = [{ x: lastPoint.x / art.clientWidth, y: lastPoint.y / art.clientHeight }];
    erasePaths.push(currentPath);
    eraseSegment(null, lastPoint);
    sparkle(lastPoint.x, lastPoint.y, 12);
    checkCoverage(true);
    if (touches >= 3) complete();
    try { maskCanvas.setPointerCapture(event.pointerId); } catch {}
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
    sparkle(point.x, point.y, distance > 18 ? 6 : 3);
    lastPoint = point;
    checkCoverage();
    if (performance.now() - dragStartedAt >= 5000 && dragDistance >= 20) complete();
  });
  const endStroke = (event) => {
    if (!dragging || event.pointerId !== activePointer) return;
    clearTimeout(holdTimer); dragging = false; activePointer = null;
    currentPath = null; lastPoint = null;
    resetIdle(); checkCoverage(true);
  };
  maskCanvas.addEventListener("pointerup", endStroke);
  maskCanvas.addEventListener("pointercancel", endStroke);
  maskCanvas.addEventListener("lostpointercapture", endStroke);

  transitionOverlay?.classList.remove("with-carriage");
  transitionOverlay?.classList.add("is-active");
  window.setTimeout(() => transitionOverlay?.classList.remove("is-active", "with-carriage"), 1750);
}