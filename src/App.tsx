/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect, useState, useCallback } from 'react';
import { ArrowRight, Github, Twitter, Linkedin, Dices } from 'lucide-react';
import { z } from 'zod';

// 1. Esquema Zod para tener control total sobre la vibra, colores y físicas
const themeSchema = z.object({
  imageSrc: z.string().url(),
  accentColor: z.string(),
  gradFrom: z.string(),
  gradVia: z.string(),
  gradTo: z.string(),
  blockSize: z.number().min(8).max(32),
  particleSizeRatio: z.number().min(0.5).max(1),
  hoverDistance: z.number().min(50).max(300),
  clickExplosion: z.number().min(100).max(800),
  bounceCount: z.number().min(0.01).max(0.2),
  friction: z.number().min(0.7).max(0.99),
  shape: z.enum(['square', 'circle']),
});

// 2. Tema base que coincide con el diseño original
const defaultTheme = {
  imageSrc: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=2564&auto=format&fit=crop',
  accentColor: '#ec4899', // pink-500
  gradFrom: '#ec4899', // pink-500
  gradVia: '#a855f7', // purple-500
  gradTo: '#6366f1', // indigo-500
  blockSize: 16,
  particleSizeRatio: 0.85,
  hoverDistance: 150,
  clickExplosion: 400,
  bounceCount: 0.05,
  friction: 0.88,
  shape: 'square',
};

// Generador de colores HSL controlados para garantizar contraste sobre fondos oscuros
// Mantenemos una saturación alta (70-100%) y una luminosidad media-alta (60-80%)
const getVibrantColor = (hueOffset = 0, baseHue = Math.random() * 360) => {
  const h = (baseHue + hueOffset) % 360;
  const s = Math.floor(Math.random() * 30 + 70); // 70% - 100%
  const l = Math.floor(Math.random() * 20 + 60); // 60% - 80%
  return `hsl(${h}, ${s}%, ${l}%)`;
};

const calcZoneLuminosity = (
  data: Uint8ClampedArray,
  width: number,
  startRow: number,
  endRow: number
): number => {
  let total = 0;
  let count = 0;
  for (let y = startRow; y < endRow; y += 4) {
    for (let x = 0; x < width; x += 4) {
      const i = (y * width + x) * 4;
      total += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      count++;
    }
  }
  return count > 0 ? total / count : 0;
};

const IMAGES = [
  'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=2564&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1604871000636-074fa5117945?q=80&w=2564&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1558470598-a5dda9640f68?q=80&w=2564&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1614850523459-c2f4c699c52e?q=80&w=2564&auto=format&fit=crop',
  "https://images.unsplash.com/photo-1543411789-ca12d5f935ba?q=80&w=3474&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D"
];

// 3. Generador para crear y validar una nueva vibra basada en el esquema
const generateRandomTheme = () => {
  const baseHue = Math.floor(Math.random() * 360);
  
  const rawTheme = {
    imageSrc: IMAGES[Math.floor(Math.random() * IMAGES.length)],
    accentColor: getVibrantColor(0, baseHue),
    gradFrom: getVibrantColor(0, baseHue),
    gradVia: getVibrantColor(30, baseHue), // Colores análogos para un degradado suave
    gradTo: getVibrantColor(60, baseHue),
    blockSize: defaultTheme.blockSize,
    particleSizeRatio: Math.random() * (0.95 - 0.6) + 0.6,
    hoverDistance: Math.floor(Math.random() * (250 - 80 + 1) + 80),
    clickExplosion: Math.floor(Math.random() * (600 - 200 + 1) + 200),
    bounceCount: Math.random() * (0.15 - 0.02) + 0.02,
    friction: Math.random() * (0.95 - 0.8) + 0.8,
    shape: (['square', 'circle'] as const)[Math.floor(Math.random() * 2)],
  };
  return themeSchema.parse(rawTheme);
};

type GridShape = 'square' | 'circle';

function drawParticle(
  ctx: CanvasRenderingContext2D,
  p: { x: number; y: number; size: number; color: string },
  shape: GridShape
) {
  ctx.fillStyle = p.color;
  const cx = p.x + p.size / 2;
  const cy = p.y + p.size / 2;
  const r = p.size / 2;

  if (shape === 'square') {
    ctx.fillRect(p.x, p.y, p.size, p.size);
    return;
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

// --- COMPONENTE DE CAPA INDIVIDUAL ---
// Extraemos la vista principal a una capa. Esto nos permite apilar el tema viejo
// y el nuevo, revelando el nuevo con un clip-path radial.
function ThemeLayer({ layer, isTop, onReady, onRemix, onTransitionEnd }: any) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number | null>(null);
  const particlesRef = useRef<any[]>([]);
  const mouseRef = useRef({ x: -1000, y: -1000, isExploding: false, explodeX: 0, explodeY: 0 });

  // Referencia estable para onReady para evitar ciclos en useEffect
  const onReadyRef = useRef(onReady);
  useEffect(() => { onReadyRef.current = onReady; }, [onReady]);

  const resetOnMouseLeave = useCallback(() => {
    mouseRef.current.x = -1000;
    mouseRef.current.y = -1000;
    particlesRef.current.forEach(p => {
      p.x = p.originX;
      p.y = p.originY;
      p.vx = 0;
      p.vy = 0;
    });
  }, []);

  // Estado de la animación de la onda expansiva
  const [radius, setRadius] = useState(layer.origin ? 0 : 20000);
  const [isAnimating, setIsAnimating] = useState(false);
  const [textDark, setTextDark] = useState(false);

  // Inicialización del Canvas y carga de imagen
  const initCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    
    img.onload = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      
      if (width === 0 || height === 0) return;

      canvas.width = width;
      canvas.height = height;

      const imgAspect = img.width / img.height;
      const canvasAspect = width / height;
      let drawWidth, drawHeight, offsetX = 0, offsetY = 0;

      if (canvasAspect > imgAspect) {
        drawWidth = width;
        drawHeight = width / imgAspect;
        offsetY = (height - drawHeight) / 2;
      } else {
        drawHeight = height;
        drawWidth = height * imgAspect;
        offsetX = (width - drawWidth) / 2;
      }

      ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
      const imageData = ctx.getImageData(0, 0, width, height).data;

      // Measure luminosity in the center zone where the main content lives.
      // The radial overlay applies ~black/50 there, and particles render at 80% brightness,
      // giving an effective multiplier of ~0.4. Above 80 effective L (raw > 200) = very bright bg.
      const centerL = calcZoneLuminosity(imageData, width, Math.floor(height * 0.3), Math.floor(height * 0.7));
      setTextDark(centerL * 0.4 > 80);

      const cols = Math.ceil(width / layer.theme.blockSize);
      const rows = Math.ceil(height / layer.theme.blockSize);
      const particles = [];

      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const px = x * layer.theme.blockSize;
          const py = y * layer.theme.blockSize;
          
          const sampleX = Math.floor(px + layer.theme.blockSize / 2);
          const sampleY = Math.floor(py + layer.theme.blockSize / 2);
          
          if (sampleX >= width || sampleY >= height) continue;

          const index = (sampleY * width + sampleX) * 4;
          const r = imageData[index];
          const g = imageData[index + 1];
          const b = imageData[index + 2];
          const a = imageData[index + 3] / 255;
          
          const color = `rgba(${r * 0.8}, ${g * 0.8}, ${b * 0.8}, ${a})`;

          particles.push({
            x: px, y: py,
            originX: px, originY: py,
            vx: 0, vy: 0,
            color: color,
            size: layer.theme.blockSize * layer.theme.particleSizeRatio
          });
        }
      }
      
      particlesRef.current = particles;
      ctx.clearRect(0, 0, width, height);

      // Notificamos a la aplicación principal que el canvas terminó de prepararse
      if (onReadyRef.current) onReadyRef.current();
    };

    img.src = layer.theme.imageSrc;
  }, [layer.theme]);

  // Disparar la onda expansiva una vez que la capa está lista
  useEffect(() => {
    if (layer.isReady && layer.origin) {
      // Un pequeño retraso para asegurar que el DOM registró el radio inicial (0)
      requestAnimationFrame(() => {
        const maxR = Math.hypot(window.innerWidth, window.innerHeight);
        setRadius(maxR);
        setIsAnimating(true);
      });
    }
  }, [layer.isReady, layer.origin]);

  // Manejo de cambio de tamaño de ventana
  useEffect(() => {
    initCanvas();
    let resizeTimer: any;
    const handleResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(initCanvas, 200);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [initCanvas]);

  // Solo rastreamos el mouse en la capa superior (para optimizar)
  useEffect(() => {
    if (!isTop) return;
    
    const isInteractiveTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      return !!(target.closest('button') || target.closest('a'));
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (isInteractiveTarget(e.target)) {
        resetOnMouseLeave();
        return;
      }
      const { clientX, clientY } = e;
      if (clientX <= 0 || clientX >= window.innerWidth || clientY <= 0 || clientY >= window.innerHeight) {
        resetOnMouseLeave();
        return;
      }
      mouseRef.current.x = clientX;
      mouseRef.current.y = clientY;
    };
    
    const handleMouseLeave = () => {
      resetOnMouseLeave();
    };

    const handleClick = (e: MouseEvent) => {
      if (isInteractiveTarget(e.target)) return;
      mouseRef.current.explodeX = e.clientX;
      mouseRef.current.explodeY = e.clientY;
      mouseRef.current.isExploding = true;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('click', handleClick);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('click', handleClick);
    };
  }, [isTop, resetOnMouseLeave]);

  // Bucle de físicas del Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const { hoverDistance, clickExplosion, bounceCount, friction } = layer.theme;

      particlesRef.current.forEach(p => {
        const dxOrigin = p.originX - p.x;
        const dyOrigin = p.originY - p.y;
        p.vx += dxOrigin * bounceCount;
        p.vy += dyOrigin * bounceCount;

        const dxMouse = p.x - mouseRef.current.x;
        const dyMouse = p.y - mouseRef.current.y;
        const distMouse = Math.sqrt(dxMouse * dxMouse + dyMouse * dyMouse);
        
        if (distMouse < hoverDistance) {
          const forceDirectionX = dxMouse / distMouse;
          const forceDirectionY = dyMouse / distMouse;
          const force = (hoverDistance - distMouse) / hoverDistance;
          p.vx += forceDirectionX * force * 2;
          p.vy += forceDirectionY * force * 2;
        }

        if (mouseRef.current.isExploding) {
          const dxExplode = p.x - mouseRef.current.explodeX;
          const dyExplode = p.y - mouseRef.current.explodeY;
          const distExplode = Math.sqrt(dxExplode * dxExplode + dyExplode * dyExplode);
          
          if (distExplode < clickExplosion) {
            const forceDirectionX = dxExplode / distExplode;
            const forceDirectionY = dyExplode / distExplode;
            const force = (clickExplosion - distExplode) / clickExplosion;
            p.vx += forceDirectionX * force * 45;
            p.vy += forceDirectionY * force * 45;
          }
        }

        p.vx *= friction;
        p.vy *= friction;
        p.x += p.vx;
        p.y += p.vy;

        drawParticle(ctx, p, layer.theme.shape);
      });

      mouseRef.current.isExploding = false;
      animationRef.current = requestAnimationFrame(animate);
    };

    animate();
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [layer.theme]);

  // Limpiar capas viejas cuando termina la animación
  const handleTransitionEnd = (e: any) => {
    if (e.target === e.currentTarget && e.propertyName === 'clip-path' && isAnimating) {
      setIsAnimating(false);
      onTransitionEnd();
    }
  };

  return (
    <div 
      onTransitionEnd={handleTransitionEnd}
      onMouseLeave={isTop ? resetOnMouseLeave : undefined}
      className={`absolute inset-0 w-full h-full overflow-hidden text-white font-sans bg-[#050505] ${!isTop ? 'pointer-events-none' : ''}`}
      style={{
        clipPath: layer.origin ? `circle(${radius}px at ${layer.origin.x}px ${layer.origin.y}px)` : 'none',
        transition: layer.origin ? 'clip-path 1.2s cubic-bezier(0.64, 0.04, 0.35, 1)' : 'none',
        zIndex: layer.id,
        '--accent': layer.theme.accentColor,
        '--grad-from': layer.theme.gradFrom,
        '--grad-via': layer.theme.gradVia,
        '--grad-to': layer.theme.gradTo,
      } as any}
    >
      <style dangerouslySetInnerHTML={{__html: `
        ::selection { background-color: var(--accent); color: white; }
      `}} />
      
      {/* Fondo Interactivo */}
      <canvas ref={canvasRef} className="absolute inset-0 z-0 pointer-events-none" />

      {/* Degradado radial oscuro central */}
      <div className="absolute inset-0 z-0 pointer-events-none bg-radial-gradient from-black/50 via-black/85 to-[#050505]" />

      {/* Gradientes lineales en bordes: refuerzan contraste en nav y footer */}
      <div className="absolute inset-x-0 top-0 h-48 z-[1] pointer-events-none bg-gradient-to-b from-black/70 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-48 z-[1] pointer-events-none bg-gradient-to-t from-black/70 to-transparent" />

      {/* Contenedor Principal */}
      <div className="relative z-10 flex flex-col h-full pointer-events-none">
        
        {/* Navegación */}
        <nav className="flex justify-between items-center px-8 py-6 pointer-events-auto">
          <div
            className="text-2xl font-bold tracking-tighter mix-blend-difference text-white"
            style={{ textShadow: '0 0 2px rgba(0,0,0,1), 0 1px 4px rgba(0,0,0,1), 0 3px 12px rgba(0,0,0,0.9)' }}
          >
            feipower<span style={{ color: 'var(--accent)' }}>.</span>
          </div>
          <div
            className={`hidden md:flex gap-8 text-sm font-medium tracking-wide transition-colors duration-500 ${textDark ? 'text-gray-800' : 'text-gray-300'}`}
            style={{ textShadow: textDark
              ? '0 0 2px rgba(255,255,255,0.8), 0 1px 4px rgba(255,255,255,0.5)'
              : '0 0 2px rgba(0,0,0,1), 0 1px 4px rgba(0,0,0,1), 0 3px 12px rgba(0,0,0,0.9)' }}
          >
            <a href="#" className={`transition-colors duration-500 ${textDark ? 'hover:text-gray-900' : 'hover:text-white'}`}>Trabajo</a>
            <a href="#" className={`transition-colors duration-500 ${textDark ? 'hover:text-gray-900' : 'hover:text-white'}`}>Playground</a>
            <a href="#" className={`transition-colors duration-500 ${textDark ? 'hover:text-gray-900' : 'hover:text-white'}`}>Nosotros</a>
            <a href="#" className={`transition-colors duration-500 ${textDark ? 'hover:text-gray-900' : 'hover:text-white'}`}>Contacto</a>
          </div>
        </nav>

        {/* Contenido Central */}
        <main className="flex-1 flex flex-col items-center justify-center text-center px-4 max-w-5xl mx-auto w-full">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 backdrop-blur-md mb-8 pointer-events-auto cursor-pointer hover:bg-white/10 transition-colors">
            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            <span className="text-xs font-medium tracking-wide text-gray-300 uppercase">Full-stack AI development agency</span>
          </div>

          <h1
            className={`text-6xl md:text-8xl lg:text-9xl font-black tracking-tighter leading-[0.9] mb-6 drop-shadow-2xl pointer-events-auto cursor-default transition-colors duration-500 ${textDark ? 'text-gray-900' : 'text-white'}`}
            style={{ textShadow: textDark
              ? '0 0 3px rgba(255,255,255,0.9), 0 2px 8px rgba(255,255,255,0.6)'
              : '0 0 2px rgba(0,0,0,1), 0 1px 4px rgba(0,0,0,1), 0 3px 12px rgba(0,0,0,0.95), 0 8px 28px rgba(0,0,0,0.85)' }}
          >
            feipower<br />
            <span
              className="text-transparent bg-clip-text"
              style={{ backgroundImage: 'linear-gradient(to right, var(--grad-from), var(--grad-via), var(--grad-to))', textShadow: 'none' }}
            >
              Full-stack + IA
            </span>
          </h1>

          <p
            className={`text-lg md:text-xl max-w-2xl mb-10 font-light leading-relaxed pointer-events-auto cursor-default transition-colors duration-500 ${textDark ? 'text-gray-700' : 'text-gray-400'}`}
            style={{ textShadow: textDark
              ? '0 0 2px rgba(255,255,255,0.8), 0 1px 4px rgba(255,255,255,0.5)'
              : '0 0 2px rgba(0,0,0,1), 0 1px 4px rgba(0,0,0,1), 0 3px 12px rgba(0,0,0,0.9), 0 6px 20px rgba(0,0,0,0.8)' }}
          >
            Agencia de desarrollo full stack con IA: productos, integraciones y experiencias digitales interactivas, de la idea a producción.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 pointer-events-auto">
            <button 
              className="group flex items-center justify-center gap-2 bg-white text-black px-8 py-4 rounded-full font-semibold hover:bg-gray-200 transition-all hover:scale-105 active:scale-95"
              style={{ textShadow: '0 0 1px rgba(0,0,0,0.2), 0 1px 2px rgba(0,0,0,0.15)', boxShadow: '0 0 1px rgba(0,0,0,0.5), 0 2px 8px rgba(0,0,0,0.4)' }}
            >
              Ver Proyectos
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </button>
            <button 
              className="flex items-center justify-center gap-2 bg-white/10 border border-white/20 text-white px-8 py-4 rounded-full font-semibold hover:bg-white/20 backdrop-blur-md transition-all hover:scale-105 active:scale-95"
              style={{ textShadow: '0 0 1px rgba(0,0,0,0.8), 0 1px 3px rgba(0,0,0,0.7)', boxShadow: '0 0 1px rgba(0,0,0,0.4), 0 2px 8px rgba(0,0,0,0.35)' }}
            >
              Contactar
            </button>
          </div>
        </main>

        {/* Footer */}
        <footer className="flex justify-between items-end px-8 py-6 pointer-events-auto relative">
          <div className="text-sm text-gray-500 font-medium">
            © {new Date().getFullYear()} feipower
          </div>
          
          <button 
            onClick={onRemix}
            className="absolute left-1/2 -translate-x-1/2 flex items-center gap-2 px-5 py-3 bg-white/10 border border-white/20 rounded-full text-sm font-bold shadow-lg hover:bg-white/20 backdrop-blur-md transition-all active:scale-95 text-white overflow-hidden group"
            style={{ textShadow: '0 0 1px rgba(0,0,0,0.8), 0 1px 3px rgba(0,0,0,0.7)', boxShadow: '0 0 1px rgba(0,0,0,0.4), 0 2px 8px rgba(0,0,0,0.35)' }}
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:animate-[shimmer_1.5s_infinite]" />
            <Dices className="w-5 h-5 text-[var(--accent)]" />
            Remezclar Tema
          </button>

          <div className="flex gap-4">
            <a href="#" className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/20 hover:scale-110 backdrop-blur-md transition-all">
              <Github className="w-4 h-4" />
            </a>
            <a href="#" className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/20 hover:scale-110 backdrop-blur-md transition-all">
              <Twitter className="w-4 h-4" />
            </a>
            <a href="#" className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/20 hover:scale-110 backdrop-blur-md transition-all">
              <Linkedin className="w-4 h-4" />
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
}


// --- APLICACIÓN PRINCIPAL (GESTION DE CAPAS) ---
export default function App() {
  const [layers, setLayers] = useState<any[]>([
    { id: Date.now(), theme: defaultTheme, origin: null, isReady: true }
  ]);

  const handleRemix = (e: any) => {
    // Evitamos propagaciones o recargas accidentales
    e.stopPropagation(); 
    const rect = e.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;

    const newTheme = generateRandomTheme();
    setLayers(prev => [
      ...prev,
      { id: Date.now(), theme: newTheme, origin: { x, y }, isReady: false }
    ]);
  };

  const handleLayerReady = (id: number) => {
    setLayers(prev => prev.map(l => l.id === id ? { ...l, isReady: true } : l));
  };

  const handleTransitionEnd = (id: number) => {
    // Cuando termina una capa, limpiamos cualquier capa más vieja que ella para liberar memoria.
    setLayers(prev => {
      const index = prev.findIndex(l => l.id === id);
      if (index === -1) return prev;
      return prev.slice(index);
    });
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#050505]">
      {layers.map((layer, index) => (
        <ThemeLayer
          key={layer.id}
          layer={layer}
          isTop={index === layers.length - 1}
          onReady={() => handleLayerReady(layer.id)}
          onRemix={handleRemix}
          onTransitionEnd={() => handleTransitionEnd(layer.id)}
        />
      ))}

      {/* Tailwind override utilities */}
      <style dangerouslySetInnerHTML={{__html: `
        .bg-radial-gradient {
          background-image: radial-gradient(circle at center, var(--tw-gradient-stops));
        }
        @keyframes shimmer {
          100% { transform: translateX(100%); }
        }
      `}} />
    </div>
  );
}
