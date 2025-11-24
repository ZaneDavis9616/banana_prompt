export interface AnalysisResult {
  template: string;
  variables: Record<string, string>;
  styleDescription: string;
}

export interface GeneratedImage {
  id: string;
  url: string;
  prompt: string;
  timestamp: number;
}

export enum AppState {
  IDLE = 'IDLE',
  ANALYZING = 'ANALYZING',
  EDITING = 'EDITING',
  GENERATING = 'GENERATING',
}

export interface MetaPromptConfig {
  template: string;
  values: Record<string, string>;
}
