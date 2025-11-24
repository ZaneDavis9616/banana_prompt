import React, { useState, useEffect, useRef } from 'react';
import { Dropzone } from './components/Dropzone';
import { analyzeImageForTemplate, generateImageFromPrompt } from './services/geminiService';
import { AnalysisResult, AppState, GeneratedImage } from './types';
import { IconMagic, IconRefresh, IconDownload, IconImage, IconClipboard, IconLink } from './components/Icons';

function App() {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [variables, setVariables] = useState<Record<string, string>>({});
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sourceImage, setSourceImage] = useState<string | null>(null);
  
  // URL Input State
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [isUrlLoading, setIsUrlLoading] = useState(false);

  // Parse template to find variable keys (without brackets)
  const getTemplateKeys = (template: string): string[] => {
    const regex = /{{([^}]+)}}/g;
    const keys: string[] = [];
    let match;
    while ((match = regex.exec(template)) !== null) {
      keys.push(match[1]);
    }
    // Unique keys
    return Array.from(new Set(keys));
  };

  const constructPrompt = () => {
    if (!analysisResult) return "";
    let prompt = analysisResult.template;
    Object.entries(variables).forEach(([key, value]) => {
      prompt = prompt.replace(new RegExp(`{{${key}}}`, 'g'), value);
    });
    return prompt;
  };

  const handleImageSelected = async (base64: string, mimeType: string) => {
    setSourceImage(`data:${mimeType};base64,${base64}`);
    setAppState(AppState.ANALYZING);
    setError(null);
    setGeneratedImage(null);
    
    try {
      const result = await analyzeImageForTemplate(base64, mimeType);
      setAnalysisResult(result);
      // Initialize variables with defaults
      setVariables(result.variables);
      setAppState(AppState.EDITING);
    } catch (err: any) {
      setError(err.message || "Failed to analyze image.");
      setAppState(AppState.IDLE);
    }
  };

  const processFileBlob = (blob: Blob) => {
      if (!blob.type.startsWith('image/')) {
        setError("The content is not a supported image type.");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        const base64Data = result.split(',')[1];
        const mimeType = result.split(',')[0].match(/:(.*?);/)![1];
        handleImageSelected(base64Data, mimeType);
      };
      reader.readAsDataURL(blob);
  };

  const handleUrlSubmit = async (urlOverride?: string) => {
    const targetUrl = urlOverride || imageUrlInput;
    if (!targetUrl) return;
    
    // If triggered via paste, update the input UI too
    if (urlOverride) setImageUrlInput(urlOverride);

    setError(null);
    setIsUrlLoading(true);

    try {
      // Attempt to fetch the image with CORS mode
      const response = await fetch(targetUrl, { method: 'GET', mode: 'cors' });
      
      if (!response.ok) {
        throw new Error(`Server returned status ${response.status}`);
      }

      const blob = await response.blob();
      
      if (!blob.type.startsWith('image/')) {
        // Specific user guidance for common mistake (pasting website URL instead of image URL)
        if (blob.type.includes('text/html')) {
           throw new Error("This link is a webpage, not an image file. Right-click the image and select 'Copy Image Address'.");
        }
        throw new Error(`URL returned '${blob.type}' instead of an image file.`);
      }
      
      processFileBlob(blob);
    } catch (err: any) {
      console.error("Url load error:", err);
      
      let msg = "Could not load image.";
      
      // Heuristic for CORS errors
      if (err.name === 'TypeError' && err.message === 'Failed to fetch') {
        msg = "Access Blocked (CORS): This website prevents direct access. Please save the image and upload it manually.";
      } else if (err.message) {
        msg = err.message;
      }
      
      setError(msg);
    } finally {
      setIsUrlLoading(false);
    }
  };

  // Modern browsers often block navigator.clipboard.read() in iframes.
  // We use a "Paste Zone" that listens to the native paste event.
  const handlePasteEvent = (e: React.ClipboardEvent) => {
    const items = e.clipboardData.items;
    let handled = false;
    
    // 1. Check for Image Files
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf("image") !== -1) {
        const blob = items[i].getAsFile();
        if (blob) {
          processFileBlob(blob);
          handled = true;
          break; 
        }
      }
    }

    // 2. Check for URL Text
    if (!handled) {
      const text = e.clipboardData.getData('text');
      if (text && (text.startsWith('http://') || text.startsWith('https://'))) {
        handleUrlSubmit(text);
        handled = true;
      }
    }

    if (!handled) {
      setError("Paste contained no image data or valid URL.");
    }
  };

  const handleGenerate = async () => {
    const finalPrompt = constructPrompt();
    if (!finalPrompt) return;

    setAppState(AppState.GENERATING);
    setError(null);

    try {
      const imageUrl = await generateImageFromPrompt(finalPrompt);
      setGeneratedImage(imageUrl);
      setAppState(AppState.EDITING);
    } catch (err: any) {
      setError(err.message || "Failed to generate image.");
      setAppState(AppState.EDITING);
    }
  };

  const handleVariableChange = (key: string, value: string) => {
    setVariables(prev => ({
      ...prev,
      [key]: value
    }));
  };

  const reset = () => {
    setAppState(AppState.IDLE);
    setAnalysisResult(null);
    setSourceImage(null);
    setGeneratedImage(null);
    setVariables({});
    setError(null);
    setImageUrlInput("");
  };

  return (
    <div className="min-h-screen bg-dark-900 text-slate-200 font-sans selection:bg-banana-500/30 selection:text-banana-200">
      
      {/* Header */}
      <header className="border-b border-dark-700 bg-dark-900/50 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 cursor-pointer" onClick={reset}>
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-banana-400 to-banana-600 flex items-center justify-center">
              <IconMagic className="text-white w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-banana-200 to-banana-500">
              Banana Meta-Prompter
            </h1>
          </div>
          <div className="text-xs text-slate-500 font-mono hidden sm:block">
            Powered by Gemini 2.5 Flash & Image
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {error && (
          <div className="mb-6 p-4 rounded-lg bg-red-500/10 border border-red-500/20 text-red-200 text-sm flex items-center animate-fade-in-up">
            <span className="mr-2 text-xl">⚠️</span> 
            <span>{error}</span>
            <button onClick={() => setError(null)} className="ml-auto text-red-300 hover:text-white">✕</button>
          </div>
        )}

        {/* Phase 1: Upload */}
        {appState === AppState.IDLE && (
          <div className="max-w-5xl mx-auto mt-8 animate-fade-in-up">
            <div className="text-center mb-10">
              <h2 className="text-3xl font-bold text-white mb-3">Reverse Engineer Any Image</h2>
              <p className="text-slate-400">
                Upload locally or paste from clipboard to extract style templates.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              
              {/* Left Column: Local Upload */}
              <div className="flex flex-col gap-2">
                <div className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Local File</div>
                <Dropzone onImageSelected={handleImageSelected} />
              </div>

              {/* Right Column: Quick Actions */}
              <div className="flex flex-col gap-6">
                
                {/* Paste Zone */}
                <div className="flex flex-col gap-2 flex-1">
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Clipboard</div>
                  <div 
                    tabIndex={0}
                    onPaste={handlePasteEvent}
                    className="flex-1 min-h-[140px] bg-dark-800 border-2 border-dashed border-dark-600 hover:border-banana-500/50 hover:bg-dark-800/80 rounded-xl flex flex-col items-center justify-center cursor-text transition-all outline-none focus:border-banana-500 focus:bg-dark-800 group"
                  >
                    <IconClipboard className="w-8 h-8 text-dark-500 group-focus:text-banana-400 group-hover:text-banana-400/70 mb-2 transition-colors" />
                    <span className="text-sm font-semibold text-slate-300">Click here & Press <kbd className="px-1.5 py-0.5 rounded bg-dark-700 border border-dark-600 text-slate-400 text-xs font-mono">Ctrl</kbd> + <kbd className="px-1.5 py-0.5 rounded bg-dark-700 border border-dark-600 text-slate-400 text-xs font-mono">V</kbd></span>
                    <span className="text-xs text-slate-500 mt-1">Paste image or URL directly</span>
                  </div>
                </div>

                {/* URL Input */}
                <div className="flex flex-col gap-2">
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Image Link</div>
                  <div className="relative flex items-center">
                    <div className="absolute left-3 text-slate-500">
                      <IconLink className="w-5 h-5" />
                    </div>
                    <input 
                      type="text" 
                      placeholder="Paste direct image URL..." 
                      className="w-full bg-dark-800 border border-dark-600 rounded-lg py-3 pl-10 pr-12 text-sm text-slate-200 focus:outline-none focus:border-banana-500 transition-colors placeholder-slate-600"
                      value={imageUrlInput}
                      onChange={(e) => setImageUrlInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleUrlSubmit()}
                    />
                    <button 
                      onClick={() => handleUrlSubmit()}
                      disabled={isUrlLoading || !imageUrlInput}
                      className="absolute right-2 p-1.5 bg-banana-500 rounded text-dark-900 hover:bg-banana-400 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isUrlLoading ? (
                        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                      ) : (
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                          <path fillRule="evenodd" d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.5a.75.75 0 010 1.08l-5.5 5.5a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z" clipRule="evenodd" />
                        </svg>
                      )}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 ml-1">
                    Note: Most websites block direct image linking. If it fails, save the image and upload it.
                  </p>
                </div>

              </div>
            </div>
          </div>
        )}

        {/* Phase 2: Analyzing Loading State */}
        {appState === AppState.ANALYZING && (
          <div className="max-w-xl mx-auto mt-32 flex flex-col items-center justify-center">
             <div className="relative w-24 h-24 mb-6">
                <div className="absolute inset-0 border-4 border-dark-700 rounded-full"></div>
                <div className="absolute inset-0 border-4 border-t-banana-500 rounded-full animate-spin"></div>
                {sourceImage && (
                  <img src={sourceImage} alt="Analyzing" className="absolute inset-4 rounded-full object-cover opacity-50" />
                )}
             </div>
             <h3 className="text-xl font-semibold text-white animate-pulse">Deconstructing Image DNA...</h3>
             <p className="text-slate-400 mt-2">Identifying subjects, styles, and lighting.</p>
          </div>
        )}

        {/* Phase 3 & 4: Editor & Generator */}
        {(appState === AppState.EDITING || appState === AppState.GENERATING) && analysisResult && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 h-full">
            
            {/* Left Sidebar: Controls */}
            <div className="lg:col-span-4 space-y-6">
              
              {/* Source Image Thumbnail */}
              <div className="flex items-center gap-4 p-3 bg-dark-800 rounded-lg border border-dark-700">
                 <div className="w-16 h-16 rounded bg-dark-900 overflow-hidden shrink-0">
                    <img src={sourceImage || ''} className="w-full h-full object-cover" alt="Source" />
                 </div>
                 <div>
                    <div className="text-xs text-banana-400 font-bold uppercase tracking-wider mb-1">Source Style</div>
                    <p className="text-xs text-slate-400 line-clamp-2">{analysisResult.styleDescription}</p>
                 </div>
                 <button onClick={reset} className="ml-auto text-xs text-slate-500 hover:text-white underline">New</button>
              </div>

              {/* Variable Form */}
              <div className="bg-dark-800 rounded-xl p-5 border border-dark-700 shadow-xl">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-white">Template Variables</h3>
                  <span className="text-xs bg-banana-500/20 text-banana-300 px-2 py-1 rounded">Meta-Prompt</span>
                </div>
                
                <div className="space-y-4 max-h-[50vh] overflow-y-auto pr-2 custom-scrollbar">
                  {Object.keys(analysisResult.variables).map((key) => (
                    <div key={key} className="group">
                      <label className="block text-xs font-medium text-slate-400 mb-1.5 uppercase tracking-wide group-focus-within:text-banana-400 transition-colors">
                        {key.replace(/_/g, ' ')}
                      </label>
                      <input
                        type="text"
                        value={variables[key] || ''}
                        onChange={(e) => handleVariableChange(key, e.target.value)}
                        className="w-full bg-dark-900 border border-dark-600 rounded-lg px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-banana-500 focus:ring-1 focus:ring-banana-500 transition-all placeholder-slate-600"
                      />
                    </div>
                  ))}
                </div>

                <div className="mt-6 pt-6 border-t border-dark-700">
                  <button
                    onClick={handleGenerate}
                    disabled={appState === AppState.GENERATING}
                    className={`w-full py-3 px-4 rounded-lg font-bold text-dark-900 flex items-center justify-center gap-2 transition-all transform active:scale-95 ${
                      appState === AppState.GENERATING
                      ? 'bg-slate-600 cursor-not-allowed'
                      : 'bg-gradient-to-r from-banana-400 to-banana-500 hover:from-banana-300 hover:to-banana-400 shadow-[0_0_20px_rgba(251,191,36,0.3)] hover:shadow-[0_0_30px_rgba(251,191,36,0.5)]'
                    }`}
                  >
                    {appState === AppState.GENERATING ? (
                      <>
                         <svg className="animate-spin h-5 w-5 text-dark-900" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                           <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                           <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                         </svg>
                         Generating...
                      </>
                    ) : (
                      <>
                        <IconMagic className="w-5 h-5" />
                        Generate Variation
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Right Side: Preview */}
            <div className="lg:col-span-8 flex flex-col h-full gap-6">
              
              {/* Generated Image Display */}
              <div className="flex-1 bg-black/40 rounded-xl border border-dark-700 flex items-center justify-center overflow-hidden relative min-h-[400px]">
                {generatedImage ? (
                  <div className="relative w-full h-full flex items-center justify-center group">
                     <img 
                       src={generatedImage} 
                       alt="Generated Result" 
                       className="max-h-full max-w-full object-contain shadow-2xl" 
                     />
                     <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <a 
                          href={generatedImage} 
                          download={`banana-gen-${Date.now()}.png`} 
                          className="bg-black/70 hover:bg-black text-white p-2 rounded-lg backdrop-blur-sm"
                          title="Download"
                        >
                          <IconDownload className="w-5 h-5" />
                        </a>
                     </div>
                  </div>
                ) : (
                  <div className="text-center p-8 opacity-50">
                    {appState === AppState.GENERATING ? (
                      <div className="flex flex-col items-center animate-pulse">
                        <div className="h-48 w-48 bg-banana-500/10 rounded-full blur-3xl absolute"></div>
                        <IconImage className="w-16 h-16 text-slate-600 relative z-10" />
                        <p className="mt-4 text-slate-400 relative z-10">Dreaming up pixels...</p>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center">
                        <IconImage className="w-16 h-16 text-slate-700 mb-2" />
                        <p className="text-slate-500">Adjust variables and click generate</p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Full Prompt Preview (Read Only) */}
              <div className="bg-dark-800/50 rounded-lg p-4 border border-dark-700">
                <div className="text-xs font-bold text-slate-500 uppercase mb-2">Final Compiled Prompt</div>
                <div className="font-mono text-sm text-banana-100 opacity-90 break-words whitespace-pre-wrap">
                  {constructPrompt()}
                </div>
              </div>
            </div>

          </div>
        )}
      </main>
    </div>
  );
}

export default App;