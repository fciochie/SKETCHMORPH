
import React, { useEffect, useRef, useState, useImperativeHandle, forwardRef } from 'react';
import { ImageDimensions } from '../types';

interface VideoRendererProps {
  sketchUrl: string;
  artUrl: string;
  durationMs: number;
  comparisonDurationMs: number;
  toggleSpeed: number; // Number of toggles (changes) per second
  dimensions: ImageDimensions;
  onComplete: (videoBlob: Blob) => void;
}

export interface VideoRendererHandle {
  startRecording: () => void;
}

const FRAME_RATE = 30;
const BITRATE = 20000000; // 20 Mbps

const TARGET_BLOCK_SIZE = 40; 
const TRANSITION_SOFTNESS = 0.3;

const VideoRenderer = forwardRef<VideoRendererHandle, VideoRendererProps>(({ sketchUrl, artUrl, durationMs, comparisonDurationMs, toggleSpeed, dimensions, onComplete }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [progress, setProgress] = useState(0);
  const [isCapturing, setIsCapturing] = useState(false);
  const [previewT, setPreviewT] = useState(0);

  const gridSizeRef = useRef({ x: 10, y: 10 });
  const transitionMapRef = useRef<number[][]>([]);

  useImperativeHandle(ref, () => ({
    startRecording: () => {
      if (!isCapturing) runCaptureSequence();
    }
  }));

  const calculateGrid = () => {
    gridSizeRef.current = {
      x: Math.max(10, Math.floor(dimensions.width / TARGET_BLOCK_SIZE)),
      y: Math.max(10, Math.floor(dimensions.height / TARGET_BLOCK_SIZE))
    };
  };

  const generateTransitionMap = (sketchImg: HTMLImageElement) => {
    calculateGrid();
    const { x: gx, y: gy } = gridSizeRef.current;
    const map: number[][] = [];
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = gx;
    tempCanvas.height = gy;
    const tCtx = tempCanvas.getContext('2d')!;
    tCtx.drawImage(sketchImg, 0, 0, gx, gy);
    const imgData = tCtx.getImageData(0, 0, gx, gy).data;

    for (let y = 0; y < gy; y++) {
      map[y] = [];
      for (let x = 0; x < gx; x++) {
        const idx = (y * gx + x) * 4;
        const brightness = (imgData[idx] + imgData[idx + 1] + imgData[idx + 2]) / 3 / 255;
        const jitter = Math.random() * 0.2;
        const baseTime = brightness * 0.6 + jitter; 
        map[y][x] = Math.max(0, Math.min(0.8, baseTime));
      }
    }
    transitionMapRef.current = map;
  };

  const runCaptureSequence = async () => {
    setIsCapturing(true);
    setProgress(0);
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d', { alpha: false })!;

    const imgSketch = new Image();
    const imgArt = new Image();
    imgSketch.crossOrigin = "anonymous";
    imgArt.crossOrigin = "anonymous";

    const load = (img: HTMLImageElement, src: string) => new Promise(res => { img.onload = res; img.src = src; });
    await Promise.all([load(imgSketch, sketchUrl), load(imgArt, artUrl)]);
    
    generateTransitionMap(imgSketch);

    const stream = canvas.captureStream(FRAME_RATE);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') 
      ? 'video/webm;codecs=vp9' 
      : 'video/webm';

    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: BITRATE });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      onComplete(new Blob(chunks, { type: 'video/webm' }));
      setIsCapturing(false);
    };

    recorder.start();
    const startTime = performance.now();
    const totalDuration = durationMs + comparisonDurationMs;

    const { x: gx, y: gy } = gridSizeRef.current;
    const blockW = dimensions.width / gx;
    const blockH = dimensions.height / gy;

    // Toggle interval in ms
    const toggleInterval = 1000 / toggleSpeed;

    const render = (elapsed: number) => {
      ctx.globalAlpha = 1.0;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, dimensions.width, dimensions.height);

      if (elapsed < durationMs) {
        // --- PHASE 1: SEQUENTIAL REVEAL ---
        const globalT = elapsed / durationMs;
        ctx.globalAlpha = 1.0;
        ctx.drawImage(imgSketch, 0, 0, dimensions.width, dimensions.height);

        const map = transitionMapRef.current;
        for (let y = 0; y < gy; y++) {
          for (let x = 0; x < gx; x++) {
            const startT = map[y][x];
            const t_local = Math.max(0, Math.min(1, (globalT - startT) / TRANSITION_SOFTNESS));
            if (t_local > 0) {
              ctx.globalAlpha = t_local;
              ctx.drawImage(
                imgArt, 
                x * blockW, y * blockH, blockW, blockH, 
                x * blockW, y * blockH, blockW, blockH
              );
            }
          }
        }
      } else {
        // --- PHASE 2: COMPARISON SWITCH ---
        const compElapsed = elapsed - durationMs;
        // Based on toggleSpeed: If toggleSpeed is 2, interval is 500ms.
        const showArt = Math.floor(compElapsed / toggleInterval) % 2 === 1;
        
        ctx.globalAlpha = 1.0;
        ctx.drawImage(showArt ? imgArt : imgSketch, 0, 0, dimensions.width, dimensions.height);
        
        // Dynamic Label Overlay
        ctx.fillStyle = "rgba(0,0,0,0.6)";
        ctx.beginPath();
        ctx.roundRect(40, dimensions.height - 110, 260, 70, 20);
        ctx.fill();
        
        ctx.fillStyle = "#fff";
        ctx.font = "black 26px Inter";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(showArt ? "艺术效果 ART" : "原始线条 SKETCH", 70, dimensions.height - 75);
        
        // Pulse indicator
        ctx.beginPath();
        ctx.arc(60, dimensions.height - 75, 6, 0, Math.PI * 2);
        ctx.fillStyle = showArt ? "#3b82f6" : "#ffffff";
        ctx.fill();
      }
    };

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const progressTotal = Math.min(elapsed / totalDuration, 1);
      setProgress(progressTotal * 100);
      render(elapsed);
      if (elapsed < totalDuration) requestAnimationFrame(animate);
      else setTimeout(() => recorder.stop(), 800);
    };

    requestAnimationFrame(animate);
  };

  useEffect(() => {
    if (isCapturing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    
    const imgS = new Image();
    const imgA = new Image();
    imgS.crossOrigin = "anonymous";
    imgA.crossOrigin = "anonymous";
    
    let active = true;
    let imagesLoaded = false;

    const init = async () => {
      imgS.src = sketchUrl;
      imgA.src = artUrl;
      await Promise.all([
        new Promise(res => imgS.onload = res),
        new Promise(res => imgA.onload = res)
      ]);
      if (active) {
        generateTransitionMap(imgS);
        imagesLoaded = true;
        drawPreviewLoop();
      }
    };

    const drawPreviewLoop = () => {
      if (!active || !imagesLoaded || isCapturing) return;
      const { x: gx, y: gy } = gridSizeRef.current;
      const blockW = dimensions.width / gx;
      const blockH = dimensions.height / gy;

      ctx.globalAlpha = 1.0;
      ctx.drawImage(imgS, 0, 0, dimensions.width, dimensions.height);

      const map = transitionMapRef.current;
      for (let y = 0; y < gy; y++) {
        for (let x = 0; x < gx; x++) {
          const startT = map[y][x];
          const t_local = Math.max(0, Math.min(1, (previewT - startT) / TRANSITION_SOFTNESS));
          if (t_local > 0) {
            ctx.globalAlpha = t_local;
            ctx.drawImage(
              imgA, 
              x * blockW, y * blockH, blockW, blockH, 
              x * blockW, y * blockH, blockW, blockH
            );
          }
        }
      }
      requestAnimationFrame(drawPreviewLoop);
    };

    init();
    const interval = setInterval(() => {
      setPreviewT(prev => (prev >= 1 ? 0 : prev + 0.005));
    }, 30);

    return () => { active = false; clearInterval(interval); };
  }, [sketchUrl, artUrl, isCapturing, previewT, dimensions]);

  return (
    <div className="relative w-full aspect-video rounded-3xl overflow-hidden border border-white/10 shadow-2xl bg-black flex items-center justify-center">
      <canvas ref={canvasRef} width={dimensions.width} height={dimensions.height} className="max-w-full max-h-full object-contain" />
      {isCapturing && (
        <div className="absolute inset-0 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center z-10">
          <div className="relative w-32 h-32 mb-6">
            <svg className="w-full h-full -rotate-90">
              <circle cx="64" cy="64" r="58" stroke="currentColor" strokeWidth="6" fill="transparent" className="text-white/10" />
              <circle cx="64" cy="64" r="58" stroke="currentColor" strokeWidth="6" fill="transparent" strokeDasharray={364.4} strokeDashoffset={364.4 * (1 - progress / 100)} strokeLinecap="round" className="text-red-500 transition-all duration-300" />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center font-black text-white">
              <span className="text-2xl">{Math.round(progress)}%</span>
              <span className="text-[8px] uppercase tracking-widest text-red-500">Rec</span>
            </div>
          </div>
          <h3 className="text-xl font-bold italic tracking-tight text-white px-8 text-center">录制中: {Math.round((durationMs + comparisonDurationMs)/1000)}s 高清分段视频</h3>
          <p className="text-white/40 text-[10px] mt-2 uppercase tracking-[0.3em]">对比阶段切换频率: {toggleSpeed}Hz</p>
        </div>
      )}
    </div>
  );
});

export default VideoRenderer;
