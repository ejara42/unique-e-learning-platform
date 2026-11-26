import React, { useState, useEffect, useRef } from 'react';
import { Landmark, Camera, Upload, RotateCcw, X, Check, ShieldCheck, Image as ImageIcon } from 'lucide-react';

interface MinistryLogoProps {
  size?: number;
  rounded?: boolean;
  style?: React.CSSProperties;
  className?: string;
  src?: string;
  editable?: boolean;
}

export const MinistryLogo: React.FC<MinistryLogoProps> = ({
  size = 28,
  rounded = true,
  style,
  className,
  src,
  editable = false,
}) => {
  const [imageFailed, setImageFailed] = useState(false);
  const [currentSrc, setCurrentSrc] = useState<string>('');
  const [showModal, setShowModal] = useState(false);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const modalFileInputRef = useRef<HTMLInputElement>(null);

  const loadActiveLogo = () => {
    // 1. Explicit prop src
    if (src) {
      setCurrentSrc(src);
      setImageFailed(false);
      return;
    }

    // 2. Custom picture uploaded by user saved in localStorage
    const saved = localStorage.getItem('edusphere_ministry_logo');
    if (saved) {
      setCurrentSrc(saved);
      setImageFailed(false);
      return;
    }

    // 3. Look for custom public picture /ministry-logo.png, fallback to /ministry-logo.svg
    setCurrentSrc('/ministry-logo.png');
    setImageFailed(false);
  };

  useEffect(() => {
    loadActiveLogo();

    const handleUpdate = () => {
      loadActiveLogo();
    };

    window.addEventListener('edusphere_ministry_logo_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    const handleOpenModal = () => {
      if (editable) {
        setShowModal(true);
      }
    };
    window.addEventListener('edusphere_open_ministry_logo_modal', handleOpenModal);

    return () => {
      window.removeEventListener('edusphere_ministry_logo_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
      window.removeEventListener('edusphere_open_ministry_logo_modal', handleOpenModal);
    };
  }, [src, editable]);

  useEffect(() => {
    if (!toastMessage) return;
    const timeout = window.setTimeout(() => setToastMessage(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [toastMessage]);

  const processImageFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setToastMessage('Please select a valid image file (PNG, JPG, SVG, WebP).');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (result) {
        setPreviewSrc(result);
        if (!showModal) {
          localStorage.setItem('edusphere_ministry_logo', result);
          setCurrentSrc(result);
          setImageFailed(false);
          window.dispatchEvent(new CustomEvent('edusphere_ministry_logo_updated', { detail: result }));
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processImageFile(file);
    }
  };

  const handleApplyPreview = () => {
    if (previewSrc) {
      localStorage.setItem('edusphere_ministry_logo', previewSrc);
      setCurrentSrc(previewSrc);
      setImageFailed(false);
      window.dispatchEvent(new CustomEvent('edusphere_ministry_logo_updated', { detail: previewSrc }));
      setShowModal(false);
      setPreviewSrc(null);
    }
  };

  const handleResetToDefault = () => {
    localStorage.removeItem('edusphere_ministry_logo');
    setCurrentSrc('/ministry-logo.svg');
    setImageFailed(false);
    setPreviewSrc(null);
    window.dispatchEvent(new CustomEvent('edusphere_ministry_logo_updated', { detail: null }));
    setShowModal(false);
  };

  const borderRadius = rounded ? Math.max(4, Math.floor(size * 0.22)) : 0;

  return (
    <>
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-4 z-[1200] rounded-lg bg-red-50 text-red-800 border border-red-200 px-3.5 py-2.5 text-xs font-bold shadow-lg"
        >
          {toastMessage}
        </div>
      )}

      <div
        className={`relative inline-flex items-center justify-center shrink-0 ${editable ? 'cursor-pointer' : 'cursor-default'}`}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onClick={() => {
          if (editable) {
            setShowModal(true);
          }
        }}
        title={editable ? 'Click to replace Ministry Seal / Logo with your own picture' : 'Official Portal of the Ministry of Education & Higher Learning'}
      >
        {!imageFailed && currentSrc ? (
          <img
            src={currentSrc}
            alt="Ministry of Education Seal"
            onError={() => {
              if (currentSrc === '/ministry-logo.png') {
                setCurrentSrc('/ministry-logo.svg');
              } else {
                setImageFailed(true);
              }
            }}
            style={{
              width: size,
              height: size,
              borderRadius,
              ...style,
            }}
            className={`block object-contain drop-shadow-sm ${className}`.trim()}
          />
        ) : (
          <div
            style={{
              width: size,
              height: size,
              borderRadius: rounded ? Math.max(4, Math.floor(size * 0.25)) : 0,
              ...style,
            }}
            className={`flex items-center justify-center shrink-0 text-white bg-gradient-to-br from-blue-900 to-blue-500 shadow-sm ${className}`.trim()}
          >
            <Landmark size={Math.floor(size * 0.6)} color="#FFFFFF" />
          </div>
        )}

        {/* Hover Camera Overlay if Editable */}
        {editable && isHovered && (
          <div
            style={{ borderRadius }}
            className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/75 text-white backdrop-blur-[2px] transition-all duration-200"
          >
            <Camera size={Math.max(12, Math.floor(size * 0.45))} />
          </div>
        )}

        {/* Hidden File Input */}
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept="image/*"
          className="hidden"
        />
      </div>

      {/* Modal to Replace Ministry Logo With Own Picture */}
      {showModal && (
        <div
          className="fixed inset-0 z-[99999] flex items-center justify-center p-5 bg-slate-900/65 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowModal(false);
              setPreviewSrc(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Ministry of Education Seal"
            className="w-full max-w-[480px] rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-200"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                  <ShieldCheck size={22} className="text-blue-600" />
                </div>
                <div>
                  <h3 className="m-0 text-lg font-extrabold text-slate-900">
                    Ministry of Education & Higher Learning Seal
                  </h3>
                  <p className="m-0 text-xs text-slate-500">
                    Upload official government coat of arms or ministry seal picture
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => {
                  setShowModal(false);
                  setPreviewSrc(null);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Drag & Drop Preview Box */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) {
                  processImageFile(file);
                }
              }}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 mb-5 gap-3 transition-all duration-200 ${
                isDragging ? 'bg-blue-50 border-blue-600' : 'bg-slate-50 border-slate-300'
              }`}
            >
              <div className="w-[100px] h-[100px] rounded-full bg-white border border-slate-200 flex items-center justify-center overflow-hidden shadow-md p-1.5">
                {previewSrc ? (
                  <img
                    src={previewSrc}
                    alt="Preview"
                    className="w-full h-full object-contain"
                  />
                ) : !imageFailed && currentSrc ? (
                  <img
                    src={currentSrc}
                    alt="Current Ministry Seal"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <Landmark size={48} className="text-blue-900" />
                )}
              </div>

              <div className="text-center">
                <p className="m-0 text-sm font-semibold text-slate-700">
                  {previewSrc ? 'New Ministry Picture Selected' : 'Drag & drop official seal picture here'}
                </p>
                <p className="mt-1 mb-0 text-xs text-slate-500">
                  Supports PNG, JPG, SVG, WebP (Transparent circle/square recommended)
                </p>
              </div>

              <input
                type="file"
                ref={modalFileInputRef}
                onChange={handleFileChange}
                accept="image/*"
                className="hidden"
              />

              <button
                type="button"
                onClick={() => modalFileInputRef.current?.click()}
                className="inline-flex items-center gap-2 bg-white border border-slate-300 hover:border-slate-400 hover:bg-slate-50 text-slate-900 px-4 py-2 rounded-lg text-sm font-semibold shadow-xs transition-all cursor-pointer"
              >
                <Upload size={15} className="text-blue-600" />
                <span>Choose Picture from Computer</span>
              </button>
            </div>

            {/* Permanent File Drop Notice */}
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3.5 py-2.5 mb-5 text-xs text-emerald-900 leading-relaxed">
              <strong>Permanent Seal Location:</strong> You can place your Ministry emblem as{' '}
              <code className="bg-emerald-100 px-1.5 py-0.5 rounded font-bold text-emerald-900">
                client/public/ministry-logo.png
              </code>{' '}
              to make it permanent for all users across the deployment.
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleResetToDefault}
                className="inline-flex items-center gap-1.5 text-red-600 hover:text-red-700 hover:bg-red-50 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw size={14} />
                <span>Reset to Default</span>
              </button>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setPreviewSrc(null);
                  }}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApplyPreview}
                  disabled={!previewSrc}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-sm font-semibold bg-blue-700 hover:bg-blue-800 text-white shadow-xs transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Check size={16} />
                  <span>Save Picture</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
