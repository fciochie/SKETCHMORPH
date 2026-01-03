
import React, { useState, useCallback, useRef } from 'react';
import { GeminiService } from './services/geminiService';
import { ProcessingState, GenerationResult, ImageDimensions } from './types';
import VideoRenderer, { VideoRendererHandle } from './components/VideoRenderer';

const ART_STYLES = [
  { id: 'watercolor', name: '水彩', label: 'Watercolor', icon: '🎨' },
  { id: 'oil', name: '油画', label: 'Oil Painting', icon: '🖌️' },
  { id: 'anime', name: '动漫', label: 'Anime', icon: '✨' },
  { id: 'cyberpunk', name: '赛博朋克', label: 'Cyberpunk', icon: '🌃' },
  { id: 'charcoal', name: '木炭画', label: 'Charcoal', icon: '✏️' },
  { id: '3d', name: '3D 渲染', label: '3D Render', icon: '🎲' },
];

interface GalleryItem {
  id: string;
  sketchUrl: string;
  artUrl: string;
  videoUrl: string;
  styleName: string;
  structure: number;
  creative: number;
  duration: number;
  comparisonDuration: number;
  toggleSpeed: number;
  timestamp: number;
  dimensions: ImageDimensions;
}

const App: React.FC = () => {
  const [state, setState] = useState<ProcessingState>({
    isUploading: false,
    isGenerating: false,
    isRendering: false,
    error: null,
    progress: 0,
  });

  const [selectedStyle, setSelectedStyle] = useState(ART_STYLES[0]);
  const [structureRatio, setStructureRatio] = useState(80);
  const [creativeRatio, setCreativeRatio] = useState(20);
  const [duration, setDuration] = useState(10); // Transition duration in seconds
  const [comparisonDuration, setComparisonDuration] = useState(5); // Comparison duration in seconds
  const [toggleSpeed, setToggleSpeed] = useState(2); // Toggles per second
  
  const [result, setResult] = useState<GenerationResult | null>(null);
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null);
  const [lastBase64, setLastBase64] = useState<string | null>(null);
  const [lastMimeType, setLastMimeType] = useState<string | null>(null);
  const [lastDimensions, setLastDimensions] = useState<ImageDimensions | null>(null);
  
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [previewItem, setPreviewItem] = useState<GalleryItem | null>(null);
  const [isCurrentlySaved, setIsCurrentlySaved] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const rendererRef = useRef<VideoRendererHandle>(null);

  const processGeneration = async (base64: string, mime: string, dims: ImageDimensions) => {
    setState(prev => ({ ...prev, isGenerating: true, error: null }));
    const gemini = new GeminiService();
    try {
      const artBase64 = await gemini.transformSketchToArt(base64, mime, selectedStyle.label, structureRatio, creativeRatio);
      const matchedArt = await matchImageDimensions(artBase64, dims.width, dims.height);
      
      setResult({ 
        sketchUrl: base64, 
        artUrl: matchedArt,
        dimensions: dims
      });
      setVideoBlob(null); 
      setIsCurrentlySaved(false);
    } catch (err: any) {
      setState(prev => ({ ...prev, error: "AI 生成失败，请检查网络或更换图片。" }));
    } finally {
      setState(prev => ({ ...prev, isGenerating: false }));
    }
  };

  const matchImageDimensions = (base64: string, width: number, height: number): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = base64;
    });
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const b64 = e.target?.result as string;
      const img = new Image();
      img.onload = () => {
        const dims = { width: img.naturalWidth, height: img.naturalHeight };
        setLastBase64(b64);
        setLastMimeType(file.type);
        setLastDimensions(dims);
        processGeneration(b64, file.type, dims);
      };
      img.src = b64;
    };
    reader.readAsDataURL(file);
  };

  const handleRatioChange = (val: number) => {
    setStructureRatio(val);
    setCreativeRatio(100 - val);
  };

  const startRecording = () => {
    setState(prev => ({ ...prev, isRendering: true }));
    rendererRef.current?.startRecording();
    setIsCurrentlySaved(false);
  };

  const handleCaptureComplete = useCallback((blob: Blob) => {
    setVideoBlob(blob);
    setState(prev => ({ ...prev, isRendering: false }));
  }, []);

  const addToGallery = () => {
    if (!result || !videoBlob || isCurrentlySaved) return;
    
    const videoUrl = URL.createObjectURL(videoBlob);
    const newItem: GalleryItem = {
      id: Math.random().toString(36).substr(2, 9),
      sketchUrl: result.sketchUrl,
      artUrl: result.artUrl,
      videoUrl,
      styleName: selectedStyle.name,
      structure: structureRatio,
      creative: creativeRatio,
      duration: duration,
      comparisonDuration: comparisonDuration,
      toggleSpeed: toggleSpeed,
      timestamp: Date.now(),
      dimensions: result.dimensions
    };
    setGallery(prev => [newItem, ...prev]);
    setIsCurrentlySaved(true);
  };

  const downloadFile = (url: string, filename?: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || `SketchMorph_Export_${Date.now()}.webm`;
    a.click();
  };

  const reset = () => {
    setResult(null);
    setVideoBlob(null);
    setLastBase64(null);
    setLastDimensions(null);
    setStructureRatio(80);
    setCreativeRatio(20);
    setDuration(10);
    setComparisonDuration(5);
    setToggleSpeed(2);
    setIsCurrentlySaved(false);
    setState({ isUploading: false, isGenerating: false, isRendering: false, error: null, progress: 0 });
  };

  return (
    <div className="min-h-screen bg-[#050505] text-white p-6 md:p-12 font-['Inter'] selection:bg-blue-500/30">
      <header className="max-w-7xl mx-auto mb-16 flex flex-col md:flex-row justify-between items-end gap-6 border-b border-white/5 pb-10">
        <div className="text-left">
          <div className="inline-block px-3 py-1 bg-blue-500/10 rounded-full text-[10px] font-black tracking-[0.4em] text-blue-500 mb-4 border border-blue-500/20 uppercase">
            Multi-Stage Export Engine
          </div>
          <h1 className="text-7xl font-black tracking-tighter italic leading-none">
            SKETCH<span className="text-blue-500">MORPH</span>
          </h1>
          <p className="text-white/30 mt-4 text-lg font-medium">分段式艺术变换与动态对比展示</p>
        </div>
        {result && (
          <button onClick={reset} className="px-10 py-4 bg-white/5 hover:bg-white/10 rounded-2xl text-xs font-black tracking-[0.2em] uppercase transition-all border border-white/10 backdrop-blur-xl">
            重置工作区
          </button>
        )}
      </header>

      <main className="max-w-7xl mx-auto space-y-32">
        {!result && !state.isGenerating && (
          <div className="space-y-16 animate-in fade-in duration-700">
            {/* Style Selection */}
            <div className="space-y-8">
              <h3 className="text-sm font-black uppercase tracking-[0.3em] text-white/20 text-center">第一步：选择艺术风格</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-6">
                {ART_STYLES.map((style) => (
                  <button
                    key={style.id}
                    onClick={() => setSelectedStyle(style)}
                    className={`relative p-8 rounded-[2.5rem] border-2 transition-all group overflow-hidden ${
                      selectedStyle.id === style.id 
                        ? 'bg-blue-600 border-transparent shadow-[0_0_40px_rgba(37,99,235,0.3)] scale-105' 
                        : 'bg-white/5 border-white/5 hover:border-white/10'
                    }`}
                  >
                    <div className="text-4xl mb-4 group-hover:scale-110 transition-transform">{style.icon}</div>
                    <div className="font-black text-sm uppercase tracking-tight">{style.name}</div>
                    <div className="text-[9px] uppercase font-bold tracking-widest mt-1 opacity-50">{style.label}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Upload Area */}
            <div 
              className="group relative flex flex-col items-center justify-center min-h-[45vh] glass rounded-[4rem] border-2 border-dashed border-white/5 p-12 hover:border-blue-500/40 transition-all cursor-pointer overflow-hidden"
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="absolute inset-0 bg-blue-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
              <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileUpload} />
              <div className="w-24 h-24 rounded-3xl bg-blue-600 flex items-center justify-center mb-10 shadow-2xl shadow-blue-600/30 group-hover:rotate-12 transition-all">
                <svg className="w-12 h-12 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M12 4v16m8-8H4" />
                </svg>
              </div>
              <h2 className="text-5xl font-black mb-4 tracking-tight text-white">第二步：上传简笔画</h2>
              <p className="text-white/40 text-center max-w-sm text-xl font-medium leading-relaxed">
                视频将包含两部分：<br/>1. 艺术渐变过程<br/>2. 原图/生成图对比切换
              </p>
            </div>
          </div>
        )}

        {state.isGenerating && (
          <div className="flex flex-col items-center justify-center min-h-[60vh] glass rounded-[4rem] p-12 text-center">
            <div className="relative w-32 h-32 mb-12">
              <div className="absolute inset-0 border-[8px] border-blue-500/10 rounded-full" />
              <div className="absolute inset-0 border-[8px] border-t-blue-600 rounded-full animate-spin shadow-[0_0_30px_rgba(37,99,235,0.4)]" />
            </div>
            <h2 className="text-5xl font-black mb-6 tracking-tighter italic text-white">AI 正在分阶段构建...</h2>
            <p className="text-blue-400 font-bold tracking-widest uppercase text-xs">尺寸同步合成中</p>
          </div>
        )}

        {result && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-12 animate-in slide-in-from-bottom-20 duration-1000">
            {/* Control Panel */}
            <div className="xl:col-span-4 space-y-8">
              <div className="glass p-10 rounded-[3rem] border border-white/10 space-y-10">
                <h3 className="text-2xl font-black italic tracking-tight text-white">第三步：精细调节</h3>
                
                <div className="space-y-4">
                  <span className="text-[10px] font-black uppercase tracking-widest text-white/40">切换艺术风格</span>
                  <div className="grid grid-cols-3 gap-3">
                    {ART_STYLES.map((style) => (
                      <button
                        key={style.id}
                        onClick={() => setSelectedStyle(style)}
                        className={`p-3 rounded-2xl border-2 transition-all flex flex-col items-center justify-center gap-1 ${
                          selectedStyle.id === style.id 
                            ? 'bg-blue-600/20 border-blue-600 shadow-lg shadow-blue-600/10' 
                            : 'bg-white/5 border-white/5 hover:border-white/10'
                        }`}
                      >
                        <span className="text-xl">{style.icon}</span>
                        <span className="text-[9px] font-black uppercase tracking-tighter">{style.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-8">
                  <div className="space-y-4">
                    <div className="flex justify-between items-end">
                      <span className="text-[10px] font-black uppercase tracking-widest text-white/40">结构保留程度</span>
                      <span className="text-2xl font-black text-blue-500 leading-none">{structureRatio}%</span>
                    </div>
                    <input 
                      type="range" min="10" max="95" value={structureRatio} 
                      onChange={(e) => handleRatioChange(parseInt(e.target.value))}
                      className="w-full h-3 bg-white/5 rounded-full appearance-none cursor-pointer accent-blue-600"
                    />
                  </div>

                  <div className="space-y-4">
                    <div className="flex justify-between items-end">
                      <span className="text-[10px] font-black uppercase tracking-widest text-white/40">创意补充比例</span>
                      <span className="text-2xl font-black text-purple-500 leading-none">{creativeRatio}%</span>
                    </div>
                    <div className="w-full h-3 bg-white/5 rounded-full overflow-hidden">
                      <div className="h-full bg-purple-600 transition-all duration-300" style={{ width: `${creativeRatio}%` }} />
                    </div>
                  </div>

                  <div className="space-y-4 border-t border-white/5 pt-6">
                    <div className="flex justify-between items-end">
                      <span className="text-[10px] font-black uppercase tracking-widest text-white/40">第一阶段：渐变时长</span>
                      <span className="text-2xl font-black text-emerald-500 leading-none">{duration}s</span>
                    </div>
                    <input 
                      type="range" min="2" max="15" value={duration} 
                      onChange={(e) => setDuration(parseInt(e.target.value))}
                      className="w-full h-3 bg-white/5 rounded-full appearance-none cursor-pointer accent-emerald-600"
                    />
                  </div>

                  <div className="space-y-6 border-t border-white/5 pt-6">
                    <div className="space-y-4">
                      <div className="flex justify-between items-end">
                        <span className="text-[10px] font-black uppercase tracking-widest text-white/40">第二阶段：对比时长</span>
                        <span className="text-2xl font-black text-orange-500 leading-none">{comparisonDuration}s</span>
                      </div>
                      <input 
                        type="range" min="2" max="10" value={comparisonDuration} 
                        onChange={(e) => setComparisonDuration(parseInt(e.target.value))}
                        className="w-full h-3 bg-white/5 rounded-full appearance-none cursor-pointer accent-orange-500"
                      />
                    </div>

                    <div className="space-y-4">
                      <div className="flex justify-between items-end">
                        <span className="text-[10px] font-black uppercase tracking-widest text-white/40">对比切换频率 (次/秒)</span>
                        <span className="text-2xl font-black text-pink-500 leading-none">{toggleSpeed} Hz</span>
                      </div>
                      <input 
                        type="range" min="1" max="10" step="1" value={toggleSpeed} 
                        onChange={(e) => setToggleSpeed(parseInt(e.target.value))}
                        className="w-full h-3 bg-white/5 rounded-full appearance-none cursor-pointer accent-pink-500"
                      />
                      <p className="text-[10px] text-white/30 uppercase tracking-widest font-bold">
                        当前设置: 每秒切换 {toggleSpeed} 次
                      </p>
                    </div>
                  </div>

                  <button 
                    onClick={() => processGeneration(lastBase64!, lastMimeType!, lastDimensions!)}
                    disabled={state.isGenerating}
                    className="w-full py-5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-2xl font-black text-xs uppercase tracking-[0.3em] transition-all shadow-xl shadow-blue-600/20 flex items-center justify-center space-x-3 text-white"
                  >
                    <svg className={`w-4 h-4 ${state.isGenerating ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    <span>{state.isGenerating ? '正在重构阶段...' : '更新 AI 视觉'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Video Preview Panel */}
            <div className="xl:col-span-8 space-y-8">
              <div className="flex items-center justify-between px-4">
                <div className="flex items-center space-x-3">
                  <div className={`w-2 h-2 rounded-full ${state.isRendering ? 'bg-red-500 animate-pulse' : 'bg-green-500'}`} />
                  <span className="text-xs font-black uppercase tracking-[0.4em] text-white/50">多阶段合成视频预览 (总时长: {duration + comparisonDuration}s)</span>
                </div>
                <div className="text-[10px] font-black text-white/20 uppercase tracking-[0.2em]">{result.dimensions.width}x{result.dimensions.height}</div>
              </div>

              <VideoRenderer 
                ref={rendererRef}
                sketchUrl={result.sketchUrl} 
                artUrl={result.artUrl} 
                durationMs={duration * 1000}
                comparisonDurationMs={comparisonDuration * 1000}
                toggleSpeed={toggleSpeed}
                dimensions={result.dimensions}
                onComplete={handleCaptureComplete}
              />

              <div className="flex flex-col md:flex-row gap-4">
                <button 
                  onClick={startRecording}
                  disabled={state.isRendering || state.isGenerating}
                  className="flex-1 py-7 bg-white text-black rounded-[2.5rem] font-black text-xl flex items-center justify-center space-x-4 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50"
                >
                  <svg className="w-8 h-8 text-red-600" fill="currentColor" viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1" fill="none" />
                    <circle cx="12" cy="12" r="6" />
                  </svg>
                  <span>{videoBlob ? '重新录制分段视频' : '录制全过程视频'}</span>
                </button>
                
                {videoBlob && (
                  <>
                    <button 
                      onClick={addToGallery}
                      className={`flex-1 py-7 rounded-[2.5rem] font-black text-sm uppercase tracking-[0.3em] flex items-center justify-center space-x-3 transition-all ${isCurrentlySaved ? 'bg-emerald-500/20 text-emerald-500 border border-emerald-500/30' : 'bg-white/5 hover:bg-white/10 text-white border border-white/10'}`}
                    >
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      <span>{isCurrentlySaved ? '已存入相册' : '保存到相册'}</span>
                    </button>
                    <button 
                      onClick={() => downloadFile(URL.createObjectURL(videoBlob))}
                      className="flex-1 py-7 bg-blue-600 text-white rounded-[2.5rem] font-black text-sm uppercase tracking-[0.3em] flex items-center justify-center space-x-3 hover:bg-blue-500 transition-all shadow-2xl shadow-blue-600/30"
                    >
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                      <span>下载高清视频</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Gallery Section */}
        {gallery.length > 0 && (
          <div className="space-y-12 animate-in fade-in duration-1000 delay-300">
            <div className="flex items-center justify-between border-b border-white/5 pb-6">
              <h2 className="text-3xl font-black italic tracking-tighter text-white">我的作品集 <span className="text-white/20">GALLERY</span></h2>
              <span className="text-[10px] font-black uppercase tracking-widest text-white/30">{gallery.length} 个作品</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
              {gallery.map((item) => (
                <div key={item.id} className="group relative glass rounded-[2.5rem] overflow-hidden border border-white/10 hover:border-blue-500/30 transition-all flex flex-col">
                  <div className="relative aspect-video cursor-pointer" onClick={() => setPreviewItem(item)}>
                    <img src={item.artUrl} className="w-full h-full object-contain" alt="Art" />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-4">
                      <div className="w-12 h-12 bg-white/20 backdrop-blur-md rounded-full flex items-center justify-center mb-2 scale-75 group-hover:scale-100 transition-transform">
                        <svg className="w-6 h-6 text-white ml-1" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
                      </div>
                      <span className="text-[10px] font-black uppercase tracking-widest text-white text-center px-4">
                        点击播放 ({item.duration + item.comparisonDuration}s)<br/>
                        <span className="opacity-50 text-[8px]">{item.toggleSpeed}Hz 对比</span>
                      </span>
                    </div>
                  </div>
                  <div className="p-6 space-y-4 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-start mb-2">
                        <span className="text-xs font-black uppercase text-blue-400">{item.styleName}</span>
                        <span className="text-[9px] font-bold text-white/20">{new Date(item.timestamp).toLocaleDateString()}</span>
                      </div>
                      <div className="flex items-center space-x-3 text-[10px] font-bold text-white/40">
                        <span>{item.dimensions.width}x{item.dimensions.height}</span>
                        <span>{item.duration}+{item.comparisonDuration}s</span>
                      </div>
                    </div>
                    <button 
                      onClick={() => downloadFile(item.videoUrl, `SketchMorph_Export_${item.id}.webm`)}
                      className="w-full py-3 bg-white/5 group-hover:bg-blue-600 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all flex items-center justify-center space-x-2 text-white"
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                      <span>下载高清视频</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {state.error && (
          <div className="mt-12 p-10 bg-red-500/10 border border-red-500/20 rounded-[3rem] text-red-400 text-center font-bold text-lg animate-bounce flex items-center justify-center space-x-4">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
            <span>{state.error}</span>
          </div>
        )}
      </main>

      {/* Watch Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-2xl flex items-center justify-center p-6 md:p-12 animate-in fade-in duration-300">
          <button 
            onClick={() => setPreviewItem(null)}
            className="absolute top-8 right-8 w-16 h-16 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white transition-all hover:rotate-90"
          >
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
          
          <div className="max-w-6xl w-full flex flex-col gap-8">
            <div className="relative aspect-video rounded-[3rem] overflow-hidden border border-white/10 shadow-[0_0_100px_rgba(37,99,235,0.2)]">
              <video 
                src={previewItem.videoUrl} 
                controls 
                autoPlay 
                className="w-full h-full object-contain bg-black"
              />
            </div>
            <div className="flex flex-col md:flex-row justify-between items-center gap-6 bg-white/5 p-8 rounded-[2.5rem] border border-white/5">
              <div>
                <h4 className="text-3xl font-black italic tracking-tighter text-white mb-2">{previewItem.styleName} - {previewItem.duration + previewItem.comparisonDuration}s 全分辨率</h4>
                <p className="text-white/40 font-bold uppercase tracking-widest text-sm">
                  包含渐变过程与 {previewItem.toggleSpeed}Hz 动态对比阶段。
                </p>
              </div>
              <button 
                onClick={() => downloadFile(previewItem.videoUrl, `SketchMorph_Export_${previewItem.id}.webm`)}
                className="px-12 py-5 bg-blue-600 text-white rounded-2xl font-black text-sm uppercase tracking-[0.3em] flex items-center justify-center space-x-3 hover:bg-blue-500 transition-all shadow-xl shadow-blue-600/30"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                <span>下载全分辨率视频</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="max-w-7xl mx-auto mt-40 pb-20 text-center">
        <div className="h-px w-full bg-gradient-to-r from-transparent via-white/5 to-transparent mb-12" />
        <p className="text-white/10 text-[10px] font-black uppercase tracking-[0.8em]">
          SKETCHMORPH CORE • MULTI-STAGE PIPELINE • 1.3.0
        </p>
      </footer>
    </div>
  );
};

export default App;
