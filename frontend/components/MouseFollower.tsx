'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export default function MouseFollower() {
    const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
    const [isHovering, setIsHovering] = useState(false);

    useEffect(() => {
        const updateMousePosition = (e: MouseEvent) => {
            setMousePosition({ x: e.clientX, y: e.clientY });

            // Check if hovering over interactive elements
            const target = e.target as HTMLElement;
            const isInteractive = target.tagName === 'BUTTON' || target.tagName === 'A' || target.closest('button') || target.closest('a');
            setIsHovering(!!isInteractive);
        };

        window.addEventListener('mousemove', updateMousePosition);

        return () => {
            window.removeEventListener('mousemove', updateMousePosition);
        };
    }, []);

    return (
        <AnimatePresence>
            {isHovering && (
                <motion.div
                    className="fixed top-0 left-0 w-8 h-8 rounded-full pointer-events-none z-50 mix-blend-difference"
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{
                        x: mousePosition.x - 16,
                        y: mousePosition.y - 16,
                        scale: 2.5,
                        opacity: 1,
                        backgroundColor: '#FFD700',
                        border: '2px solid #FF007F'
                    }}
                    exit={{ scale: 0, opacity: 0 }}
                    transition={{
                        type: "spring",
                        damping: 20,
                        stiffness: 300,
                        mass: 0.5
                    }}
                    style={{
                        boxShadow: '0 0 20px rgba(255, 255, 255, 0.5)'
                    }}
                />
            )}
        </AnimatePresence>
    );
}
