'use client';

import React from 'react';
import { motion } from 'framer-motion';

export default function SocialWallPage() {
    // Mock Data for Social Wall
    const pinnedPhotos = Array.from({ length: 12 }).map((_, i) => ({
        id: i,
        imageUrl: `https://picsum.photos/seed/wall${i}/400/${300 + (i % 3) * 50}`, // Varied heights
        user: `User ${100 + i}`,
        caption: ["Found myself! 😎", "Bharatiyam 2026 Rocks!", "Crazy night!", "Look at this vibe!"][i % 4],
        likes: Math.floor(Math.random() * 100),
    }));

    return (
        <div className="min-h-screen bg-[#0000CD] text-black font-serif p-4 overflow-hidden relative">
            {/* Background Pattern */}
            <div className="absolute inset-0 opacity-20 pointer-events-none" style={{
                backgroundImage: 'repeating-linear-gradient(45deg, #FFD700 0, #FFD700 20px, transparent 0, transparent 40px)',
                backgroundSize: '40px 40px'
            }}></div>

            <div className="max-w-7xl mx-auto relative z-10">
                <div className="text-center mb-12">
                    <h1 className="text-6xl md:text-8xl font-black text-[#FFD700] uppercase drop-shadow-[4px_4px_0px_#FF007F] transform -rotate-2 inline-block">
                        SOCIAL WALL
                    </h1>
                    <p className="text-white font-bold text-xl mt-4 uppercase tracking-widest bg-black inline-block px-4 py-1 transform rotate-1">
                        #Bharatiyam2026 • Live Feed
                    </p>
                </div>

                <div className="columns-1 md:columns-3 lg:columns-4 gap-6 space-y-6">
                    {pinnedPhotos.map((photo, index) => (
                        <motion.div
                            key={photo.id}
                            initial={{ y: 50, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            transition={{ delay: index * 0.1 }}
                            className="break-inside-avoid bg-white border-4 border-black shadow-[8px_8px_0px_0px_#000000] p-3 hover:scale-105 transition-transform duration-300"
                        >
                            <div className="relative border-2 border-black mb-3">
                                <img src={photo.imageUrl} alt="Social" className="w-full h-auto" />
                            </div>
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="font-black text-sm uppercase text-[#FF007F]">@{photo.user}</p>
                                    <p className="font-bold text-xs text-black mt-1">"{photo.caption}"</p>
                                </div>
                                <div className="flex items-center gap-1 bg-[#FFD700] px-2 py-1 border-2 border-black rounded-full">
                                    <span className="text-xs font-black">❤️ {photo.likes}</span>
                                </div>
                            </div>
                        </motion.div>
                    ))}
                </div>
            </div>
        </div>
    );
}
