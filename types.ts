
export interface ImageDimensions {
  width: number;
  height: number;
}

export interface ProcessingState {
  isUploading: boolean;
  isGenerating: boolean;
  isRendering: boolean;
  error: string | null;
  progress: number;
}

export interface GenerationResult {
  sketchUrl: string;
  artUrl: string;
  videoUrl?: string;
  dimensions: ImageDimensions;
}
