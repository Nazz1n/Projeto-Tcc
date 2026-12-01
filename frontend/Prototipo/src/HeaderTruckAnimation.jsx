import { useEffect, useRef } from 'react';

const ENTRY_SHEET = '/sprites/truck-entry-sheet.jpg';
const VEHICLE_ENTRY_SHEET = '/sprites/truck-vehicle-entry-sheet.jpg';
const DEPARTURE_SHEET = ENTRY_SHEET;

const frame = (sheet, x, y, width, height) => ({ sheet, x, y, width, height });
const standaloneFrames = (prefix, count, width, height) =>
  Array.from({ length: count }, (_, index) =>
    frame(`/sprites/${prefix}-${index + 1}.png`, 0, 0, width, height));

export const SPRITE_MAP = {
  idle: standaloneFrames('think', 1, 165, 166),
  thinking: standaloneFrames('think', 4, 165, 166),
  writing: standaloneFrames('write', 4, 168, 160),
  throwPaper: standaloneFrames('throw', 3, 245, 145),
  run: standaloneFrames('walk', 6, 108, 180),
  enterTruck: Array.from({ length: 5 }, (_, index) =>
    frame(VEHICLE_ENTRY_SHEET, 118, 150 + index * 64, 78, 64)),
  truckIdle: [frame(ENTRY_SHEET, 266, 38, 130, 84)],
  truckDrive: Array.from({ length: 28 }, (_, index) => {
    const column = index % 7;
    const row = Math.floor(index / 7);
    return frame(DEPARTURE_SHEET, column * 146, 425 + row * 84, 144, 82);
  }),
};

const WHITE_THRESHOLD = 240;
const ENTRY_DURATION = 1.6;

function isBackgroundPixel(data, pixelIndex) {
  const offset = pixelIndex * 4;
  return data[offset] > WHITE_THRESHOLD &&
    data[offset + 1] > WHITE_THRESHOLD &&
    data[offset + 2] > WHITE_THRESHOLD;
}

function removeConnectedWhiteBackground(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingEnabled = false;
  context.drawImage(image, 0, 0);

  const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = imageData;
  const pixelCount = canvas.width * canvas.height;
  const visited = new Uint8Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  let queueStart = 0;
  let queueEnd = 0;

  const enqueueIfBackground = (pixelIndex) => {
    if (visited[pixelIndex] || !isBackgroundPixel(data, pixelIndex)) return;
    visited[pixelIndex] = 1;
    queue[queueEnd] = pixelIndex;
    queueEnd += 1;
  };

  for (let x = 0; x < canvas.width; x += 1) {
    enqueueIfBackground(x);
    enqueueIfBackground((canvas.height - 1) * canvas.width + x);
  }
  for (let y = 1; y < canvas.height - 1; y += 1) {
    enqueueIfBackground(y * canvas.width);
    enqueueIfBackground(y * canvas.width + canvas.width - 1);
  }

  while (queueStart < queueEnd) {
    const pixelIndex = queue[queueStart];
    queueStart += 1;
    data[pixelIndex * 4 + 3] = 0;

    const x = pixelIndex % canvas.width;
    const y = Math.floor(pixelIndex / canvas.width);
    if (x > 0) enqueueIfBackground(pixelIndex - 1);
    if (x < canvas.width - 1) enqueueIfBackground(pixelIndex + 1);
    if (y > 0) enqueueIfBackground(pixelIndex - canvas.width);
    if (y < canvas.height - 1) enqueueIfBackground(pixelIndex + canvas.width);
  }

  context.putImageData(imageData, 0, 0);
  return canvas;
}

function loadSpriteSheets() {
  const sheets = [...new Set(Object.values(SPRITE_MAP).flatMap((clip) =>
    clip.map((sprite) => sprite.sheet)))];

  return Promise.all(sheets.map((url) => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      try {
        const source = url.endsWith('.jpg') ? removeConnectedWhiteBackground(image) : image;
        resolve([url, source]);
      } catch (error) {
        reject(new Error(`Não foi possível preparar a folha de sprites ${url}.`, { cause: error }));
      }
    };
    image.onerror = () => reject(new Error(`Não foi possível carregar a folha de sprites ${url}.`));
    image.src = url;
  }))).then((entries) => new Map(entries));
}

function drawSprite(context, sheets, sprite, x, baseline, maxWidth, maxHeight, flip = false) {
  const image = sheets.get(sprite.sheet);
  if (!image) return;

  const scale = Math.min(maxWidth / sprite.width, maxHeight / sprite.height);
  const width = sprite.width * scale;
  const height = sprite.height * scale;
  const left = flip ? x + width : x;
  context.save();
  if (flip) {
    context.translate(left, 0);
    context.scale(-1, 1);
    context.drawImage(image, sprite.x, sprite.y, sprite.width, sprite.height, 0, baseline - height, width, height);
  } else {
    context.drawImage(image, sprite.x, sprite.y, sprite.width, sprite.height, left, baseline - height, width, height);
  }
  context.restore();
}

function drawDebugGrid(canvas, sheets, sprite) {
  if (!canvas || !sprite || !sheets.has(sprite.sheet)) return;
  const context = canvas.getContext('2d');
  const width = 340;
  const height = 235;
  const image = sheets.get(sprite.sheet);
  const scale = Math.min((width - 16) / image.width, (height - 38) / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  const left = (width - drawWidth) / 2;
  const top = 26 + (height - 34 - drawHeight) / 2;
  const cropLeft = left + sprite.x * scale;
  const cropTop = top + sprite.y * scale;

  if (canvas.width !== width * 2 || canvas.height !== height * 2) {
    canvas.width = width * 2;
    canvas.height = height * 2;
  }
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  context.setTransform(2, 0, 0, 2, 0, 0);
  context.imageSmoothingEnabled = false;
  context.fillStyle = '#111923';
  context.fillRect(0, 0, width, height);
  context.drawImage(image, left, top, drawWidth, drawHeight);
  context.strokeStyle = '#536174';
  context.lineWidth = 0.5;
  context.beginPath();
  for (let x = 0; x <= image.width; x += 32) {
    const gridX = left + x * scale;
    context.moveTo(gridX, top);
    context.lineTo(gridX, top + drawHeight);
  }
  for (let y = 0; y <= image.height; y += 32) {
    const gridY = top + y * scale;
    context.moveTo(left, gridY);
    context.lineTo(left + drawWidth, gridY);
  }
  context.stroke();
  context.strokeStyle = '#ff6b2c';
  context.lineWidth = 1.5;
  context.strokeRect(cropLeft, cropTop, sprite.width * scale, sprite.height * scale);
  context.fillStyle = '#f2f5f8';
  context.font = '11px monospace';
  context.fillText(`${sprite.sheet} · x${sprite.x} y${sprite.y} ${sprite.width}×${sprite.height}`, 8, 16);
}

function drawPixelParticles(context, particles) {
  for (const particle of particles) {
    const alpha = Math.max(0, 1 - particle.age / particle.life);
    context.globalAlpha = alpha * particle.opacity;
    context.fillStyle = particle.color;
    context.fillRect(Math.round(particle.x), Math.round(particle.y), particle.size, particle.size);
  }
  context.globalAlpha = 1;
}

function HeaderTruckAnimation({
  currentStep = 1,
  isThinking = false,
  isSubmitting = false,
  isSuccess = false,
  debugGrid = false,
}) {
  const canvasRef = useRef(null);
  const debugCanvasRef = useRef(null);
  const propsRef = useRef({ currentStep, isThinking, isSubmitting, isSuccess });
  const debugRef = useRef(debugGrid);

  propsRef.current = { currentStep, isThinking, isSubmitting, isSuccess };
  debugRef.current = debugGrid;

  useEffect(() => {
    let active = true;
    let animationFrame = 0;
    let observer;
    let sheets;
    let lastTimestamp = 0;
    let frameClock = 0;
    let frameIndex = 0;
    let previousStep = propsRef.current.currentStep;
    let previousSubmitting = false;
    let activeSprite = SPRITE_MAP.idle[0];
    let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let initialized = false;
    const runtime = {
      phase: 'form',
      elapsed: 0,
      actorX: 0,
      truckX: 0,
      speed: 0,
      particles: [],
    };
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const context = canvas.getContext('2d');
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');

    const resizeCanvas = () => {
      const bounds = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(bounds.width * ratio));
      canvas.height = Math.max(1, Math.round(bounds.height * ratio));
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.imageSmoothingEnabled = false;
    };

    const draw = (timestamp) => {
      if (!active || !sheets) return;
      const bounds = canvas.getBoundingClientRect();
      const width = bounds.width;
      const height = bounds.height;
      const baseline = height - 7;
      const truckWidth = Math.min(height * 1.45, width * 0.42);
      const truckHeight = truckWidth / (SPRITE_MAP.truckIdle[0].width / SPRITE_MAP.truckIdle[0].height);
      const parkedX = Math.max(width - truckWidth - 4, width * 0.64);
      const actorWidth = Math.min(34, height * 0.55);
      const actorHeight = Math.min(height - 8, actorWidth * 1.18);
      const current = propsRef.current;
      const step = Math.max(1, Math.min(3, current.currentStep));
      const delta = lastTimestamp ? Math.min((timestamp - lastTimestamp) / 1000, 0.05) : 0;
      lastTimestamp = timestamp;

      if (!initialized) {
        runtime.truckX = parkedX;
        runtime.actorX = width * 0.1;
        initialized = true;
      }

      if (step !== previousStep) {
        if (step > previousStep) {
          if (step === 2) {
            runtime.phase = 'throw';
            runtime.elapsed = 0;
            runtime.particles.push({
              x: runtime.actorX + actorWidth,
              y: baseline - actorHeight * 0.65,
              vx: width * 0.11,
              vy: -height * 0.22,
              size: 3,
              life: 0.85,
              age: 0,
              opacity: 1,
              color: '#f5e5bd',
            });
          } else {
            runtime.phase = 'enter';
            runtime.elapsed = 0;
          }
        } else {
          runtime.phase = step === 1 ? 'form' : 'arrived';
          runtime.elapsed = 0;
          runtime.truckX = parkedX;
          runtime.actorX = step === 1 ? width * 0.1 : parkedX - actorWidth * 0.68;
        }
        previousStep = step;
        frameIndex = 0;
        frameClock = 0;
      }

      const submitting = current.isSubmitting || current.isSuccess;
      if (submitting && runtime.phase !== 'drive' && runtime.phase !== 'gone') {
        runtime.phase = 'drive';
        runtime.elapsed = 0;
        runtime.speed = 0;
        frameIndex = 0;
        frameClock = 0;
      } else if (!submitting && previousSubmitting) {
        runtime.phase = step === 3 ? 'engine' : step === 2 ? 'arrived' : 'form';
        runtime.elapsed = 0;
        runtime.truckX = parkedX;
      }
      previousSubmitting = current.isSubmitting || current.isSuccess;

      if (reducedMotion) {
        if (runtime.phase === 'drive') runtime.phase = 'gone';
        else if (runtime.phase === 'throw' || runtime.phase === 'run') runtime.phase = 'arrived';
        else if (runtime.phase === 'enter') runtime.phase = 'engine';
      } else {
        runtime.elapsed += delta;
        frameClock += delta;
        if (frameClock >= 1 / 13) {
          frameClock %= 1 / 13;
          frameIndex += 1;
        }
      }

      const lerp = (from, to, amount) => from + (to - from) * amount;
      if (runtime.phase === 'throw' && runtime.elapsed >= 0.42) {
        runtime.phase = 'run';
        runtime.elapsed = 0;
        frameIndex = 0;
      }
      if (runtime.phase === 'run') {
        const targetX = Math.max(parkedX - actorWidth * 0.7, width * 0.36);
        runtime.actorX = lerp(runtime.actorX, targetX, 1 - Math.exp(-delta * 5));
        if (Math.abs(runtime.actorX - targetX) < 1) runtime.phase = 'arrived';
      }
      if (runtime.phase === 'enter' && runtime.elapsed >= ENTRY_DURATION) {
        runtime.phase = 'engine';
        runtime.elapsed = 0;
        frameIndex = 0;
      }
      if (runtime.phase === 'drive') {
        const progress = Math.min(runtime.elapsed / 2.2, 1);
        const easeInCubic = progress * progress * progress;
        runtime.truckX = parkedX + (width + truckWidth + 8 - parkedX) * easeInCubic;
        runtime.speed = lerp(runtime.speed, 150 + easeInCubic * 310, 1 - Math.exp(-delta * 3));
        if (runtime.elapsed >= 2.2) runtime.phase = 'gone';
      }

      const engineRunning = runtime.phase === 'engine' || runtime.phase === 'drive';
      if (engineRunning && !reducedMotion && Math.random() < delta * (runtime.phase === 'drive' ? 44 : 4)) {
        const driving = runtime.phase === 'drive';
        const wheelX = runtime.truckX + truckWidth * 0.18;
        const exhaustX = runtime.truckX + truckWidth * 0.68;
        const useWheel = driving && Math.random() < 0.6;
        runtime.particles.push({
          x: useWheel ? wheelX : exhaustX,
          y: useWheel ? baseline - 5 : baseline - truckHeight * 0.78,
          vx: useWheel ? -42 - Math.random() * runtime.speed * 0.18 : -14 - Math.random() * 12,
          vy: useWheel ? -8 - Math.random() * 14 : -8 - Math.random() * 10,
          size: driving ? 5 + Math.floor(Math.random() * 4) : 2 + Math.floor(Math.random() * 3),
          life: useWheel ? 0.85 : driving ? 1.2 : 0.8,
          age: 0,
          opacity: useWheel ? 0.9 : driving ? 0.78 : 0.42,
          color: useWheel ? '#a8b2bc' : driving ? '#b5bec6' : '#87929d',
        });
      }

      runtime.particles = runtime.particles.filter((particle) => particle.age < particle.life);
      for (const particle of runtime.particles) {
        particle.age += delta;
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.vy -= 7 * delta;
      }

      context.clearRect(0, 0, width, height);
      context.fillStyle = '#2b3544';
      context.fillRect(0, baseline, width, 1);
      context.strokeStyle = '#2b3544';
      context.lineWidth = 1;
      context.setLineDash([3, 5]);
      context.beginPath();
      context.moveTo(0, baseline - 3);
      context.lineTo(width, baseline - 3);
      context.stroke();
      context.setLineDash([]);
      context.fillStyle = '#ff6b2c';
      context.globalAlpha = 0.7;
      context.fillRect(width * 0.45, baseline - 3, 7, 1);
      context.globalAlpha = 1;

      const drawClipFrame = (clipName, x, y, maxWidth, maxHeight, flip = false) => {
        const clip = SPRITE_MAP[clipName];
        const sprite = clip[Math.floor(frameIndex) % clip.length];
        activeSprite = sprite;
        drawSprite(context, sheets, sprite, x, y, maxWidth, maxHeight, flip);
      };

      const drawTruck = (x, bob = 0, clipName = 'truckIdle') => {
        const clip = SPRITE_MAP[clipName];
        const sprite = clip[Math.floor(frameIndex) % clip.length];
        activeSprite = sprite;
        drawSprite(context, sheets, sprite, x, baseline + bob, truckWidth, truckHeight);
      };

      const truckBob = runtime.phase === 'engine' ? Math.sin(timestamp * 0.025) * 0.8 : 0;
      if (runtime.phase === 'enter') {
        drawTruck(parkedX, truckBob);
        const entryProgress = Math.min(runtime.elapsed / ENTRY_DURATION, 1);
        const entryOpacity = entryProgress > 0.85 ? (1 - entryProgress) / 0.15 : 1;
        context.globalAlpha = entryOpacity;
        drawClipFrame('enterTruck', parkedX + truckWidth * 0.45, baseline, truckWidth * 0.62, truckHeight);
        context.globalAlpha = 1;
      } else if (runtime.phase !== 'gone') {
        drawTruck(runtime.truckX, truckBob, runtime.phase === 'drive' ? 'truckDrive' : 'truckIdle');
      }

      if (runtime.phase === 'form') {
        if (current.isThinking) drawClipFrame('thinking', runtime.actorX, baseline, actorWidth, actorHeight);
        else if (timestamp % 2400 < 1450) drawClipFrame('writing', runtime.actorX, baseline, actorWidth, actorHeight);
        else drawClipFrame('idle', runtime.actorX, baseline, actorWidth, actorHeight);
      } else if (runtime.phase === 'throw') {
        drawClipFrame('throwPaper', runtime.actorX, baseline, actorWidth * 1.8, actorHeight);
      } else if (runtime.phase === 'run') {
        drawClipFrame('run', runtime.actorX, baseline, actorWidth, actorHeight, false);
      } else if (runtime.phase === 'arrived') {
        drawClipFrame('idle', runtime.actorX || parkedX - actorWidth, baseline, actorWidth, actorHeight);
      }

      drawPixelParticles(context, runtime.particles);

      if (debugRef.current) drawDebugGrid(debugCanvasRef.current, sheets, activeSprite);
      animationFrame = window.requestAnimationFrame(draw);
    };

    const handleMotionChange = (event) => {
      reducedMotion = event.matches;
    };

    resizeCanvas();
    observer = new ResizeObserver(resizeCanvas);
    observer.observe(canvas);
    motionPreference.addEventListener('change', handleMotionChange);

    loadSpriteSheets().then((loadedSheets) => {
      if (!active) return;
      sheets = loadedSheets;
      animationFrame = window.requestAnimationFrame(draw);
    }).catch((error) => {
      console.error('A animação do caminhão não pôde ser inicializada.', error);
    });

    return () => {
      active = false;
      window.cancelAnimationFrame(animationFrame);
      observer?.disconnect();
      motionPreference.removeEventListener('change', handleMotionChange);
    };
  }, []);

  return (
    <div
      className={`header-truck-animation${debugGrid ? ' has-debug-grid' : ''}`}
      role="img"
      aria-label={`Animação do caminhoneiro, etapa ${currentStep} de 3${isSuccess ? ', envio concluído' : ''}`}
    >
      <canvas ref={canvasRef} className="header-truck-canvas" aria-hidden="true" />
      {debugGrid && <canvas ref={debugCanvasRef} className="header-truck-debug" aria-hidden="true" />}
    </div>
  );
}

export default HeaderTruckAnimation;
