import React, { useCallback, useState } from 'react';
import { IconUpload, IconImage } from './Icons';

interface DropzoneProps {
  onImageSelected: (base64: string, mimeType: string) => void;
}

export const Dropzone: React.FC<DropzoneProps> = ({ onImageSelected }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);

  const processFile = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    setLoadingFile(true);
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      const base64Data = result.split(',')[1];
      const mimeType = result.split(',')[0].match(/:(.*?);/)![1];
      onImageSelected(base64Data, mimeType);
      setLoadingFile(false);
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFile(e.dataTransfer.files[0]);
    }
  }, []);

  return (
    <div
      className={`relative w-full h-full min-h-[250px] border-2 border-dashed rounded-xl flex flex-col items-center justify-center transition-all duration-300 ${
        isDragging 
          ? 'border-banana-400 bg-banana-500/10' 
          : 'border-dark-600 bg-dark-800 hover:border-banana-500/50 hover:bg-dark-800/80'
      }`}
      onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <input
        type="file"
        accept="image/*"
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
        onChange={(e) => {
          if (e.target.files?.[0]) processFile(e.target.files[0]);
        }}
      />
      
      {loadingFile ? (
        <div className="flex flex-col items-center animate-pulse pointer-events-none">
          <IconImage className="w-12 h-12 text-banana-400 mb-2" />
          <span className="text-gray-400">Processing image...</span>
        </div>
      ) : (
        <div className="flex flex-col items-center text-center p-6 pointer-events-none">
          <div className="w-16 h-16 bg-dark-700 rounded-full flex items-center justify-center mb-4 text-banana-400 group-hover:scale-110 transition-transform">
            <IconUpload className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-semibold text-white mb-1">Local Upload</h3>
          <p className="text-sm text-gray-400 max-w-xs">
            Drag & drop or click to browse.
          </p>
        </div>
      )}
    </div>
  );
};