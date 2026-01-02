'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface OneDrivePickerProps {
    accessToken: string;
    onSelect: (folderId: string, folderName: string) => void;
    onClose: () => void;
}

export default function OneDrivePicker({ accessToken, onSelect, onClose }: OneDrivePickerProps) {
    const [folders, setFolders] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [currentPath, setCurrentPath] = useState<{ id: string, name: string }[]>([{ id: 'root', name: 'Files' }]);

    // Load folders on mount
    useState(() => {
        loadFolders('root');
    });

    async function loadFolders(id: string) {
        setLoading(true);
        try {
            const res = await fetch(`/api/cloud/onedrive/folders?access_token=${accessToken}&folder_id=${id}`);
            if (res.ok) {
                const data = await res.json();
                setFolders(data);
            }
        } catch (err) {
            alert("Failed to load folders");
        } finally {
            setLoading(false);
        }
    }

    const handleNavigate = (folder: any) => {
        setCurrentPath([...currentPath, { id: folder.id, name: folder.name }]);
        loadFolders(folder.id);
    }

    const handleBack = () => {
        if (currentPath.length <= 1) return;
        const newPath = [...currentPath];
        newPath.pop();
        setCurrentPath(newPath);
        loadFolders(newPath[newPath.length - 1].id);
    }

    return (
        <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
        >
            <div className="bg-[var(--background)] border-4 border-[var(--color-border)] shadow-[8px_8px_0px_0px_var(--color-border)] w-full max-w-2xl max-h-[80vh] flex flex-col">
                <div className="p-4 border-b-4 border-[var(--color-border)] bg-[var(--color-muted)] flex justify-between items-center">
                    <h3 className="font-black text-lg uppercase">Select OneDrive Folder</h3>
                    <button onClick={onClose} className="text-xl font-bold">✕</button>
                </div>

                <div className="p-2 border-b-2 border-[var(--color-border)] flex items-center gap-2">
                    {currentPath.length > 1 && (
                        <button onClick={handleBack} className="px-2 py-1 bg-gray-200 border border-black font-bold text-xs">⬅ Back</button>
                    )}
                    <span className="font-mono text-sm truncate">
                        {currentPath.map(p => p.name).join(' / ')}
                    </span>
                </div>

                <div className="flex-1 overflow-y-auto p-4 bg-white/50">
                    {loading ? (
                        <div className="text-center py-10 font-bold animate-pulse">Loading OneDrive...</div>
                    ) : (
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                            {folders.length === 0 && <p className="col-span-3 text-center opacity-50">No subfolders found here.</p>}
                            {folders.map(f => (
                                <div
                                    key={f.id}
                                    className="border-2 border-[var(--color-border)] p-3 bg-[var(--background)] hover:bg-[var(--color-secondary)] hover:text-[var(--color-primary)] cursor-pointer transition flex flex-col items-center text-center gap-2 group"
                                    onClick={() => handleNavigate(f)}
                                >
                                    <span className="text-4xl group-hover:scale-110 transition">📁</span>
                                    <span className="text-xs font-bold leading-tight">{f.name}</span>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); onSelect(f.id, f.name); }}
                                        className="mt-2 w-full bg-[var(--color-primary)] text-[var(--foreground)] text-[10px] font-black py-1 border border-black uppercase hover:brightness-110"
                                    >
                                        Select This
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </motion.div>
    );
}
