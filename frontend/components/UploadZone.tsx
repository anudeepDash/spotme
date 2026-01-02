'use client';

import { useDropzone } from 'react-dropzone';
import { useCallback, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface UploadZoneProps {
    onUpload: (files: File[]) => Promise<void>;
    isUploading: boolean;
}

export default function UploadZone({ onUpload, isUploading }: UploadZoneProps) {
    const onDrop = useCallback((acceptedFiles: File[]) => {
        if (acceptedFiles.length > 0) {
            onUpload(acceptedFiles);
        }
    }, [onUpload]);

    const { getRootProps, getInputProps, isDragActive } = useDropzone({
        onDrop,
        accept: {
            'image/*': ['.png', '.jpg', '.jpeg', '.webp']
        },
        disabled: isUploading
    });

    return (
        <div
            {...getRootProps()}
            className={`
                border-4 border-dashed rounded-none p-10 text-center cursor-pointer transition-all relative overflow-hidden
                ${isDragActive ? 'border-[var(--color-secondary)] bg-[var(--color-secondary)]/10' : 'border-[var(--color-border)] bg-[var(--background)]'}
                ${isUploading ? 'opacity-50 cursor-not-allowed' : 'hover:border-[var(--color-secondary)]'}
            `}
        >
            <input {...getInputProps()} />

            <div className="flex flex-col items-center justify-center gap-4 relative z-10">
                <div className="w-16 h-16 rounded-full bg-[var(--color-primary)] border-4 border-[var(--color-border)] flex items-center justify-center shadow-[4px_4px_0px_0px_var(--color-border)]">
                    {isUploading ? (
                        <motion.div
                            animate={{ rotate: 360 }}
                            transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                            className="text-2xl"
                        >
                            ⏳
                        </motion.div>
                    ) : (
                        <span className="text-3xl">📤</span>
                    )}
                </div>

                <div>
                    <h3 className="text-lg font-black uppercase text-[var(--foreground)]">
                        {isDragActive ? 'Drop it like it\'s hot!' : 'Drag & Drop Photos Here'}
                    </h3>
                    <p className="text-sm font-bold text-[var(--color-muted-foreground)] mt-1">
                        or click to select files
                    </p>
                </div>
            </div>

            {/* Background Stripes for retro feel */}
            {isDragActive && (
                <div className="absolute inset-0 opacity-10 pointer-events-none" style={{
                    backgroundImage: 'repeating-linear-gradient(45deg, var(--color-secondary) 0, var(--color-secondary) 10px, transparent 10px, transparent 20px)'
                }} />
            )}
        </div>
    );
}
