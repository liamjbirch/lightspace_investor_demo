import { useEffect, useRef, useState } from 'react';

export default function CustomCursor() {
    const cursorRef = useRef<HTMLDivElement>(null);
    const followerRef = useRef<HTMLDivElement>(null);

    const [hoverState, setHoverState] = useState<'default' | 'pointer' | 'text'>('default');

    // Use refs for mutable state to avoid re-renders during animation loop
    const position = useRef({ x: -100, y: -100 });
    const mousePosition = useRef({ x: -100, y: -100 });

    useEffect(() => {
        // Initial mouse position
        const onMouseMove = (e: MouseEvent) => {
            mousePosition.current = { x: e.clientX, y: e.clientY };

            // Immediate update for the main dot to avoid lag
            if (cursorRef.current) {
                cursorRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
            }
        };

        // Check for hoverable elements
        const onMouseOver = (e: MouseEvent) => {
            const target = e.target as HTMLElement;

            const isPointer =
                target.tagName.toLowerCase() === 'a' ||
                target.tagName.toLowerCase() === 'button' ||
                target.closest('a') !== null ||
                target.closest('button') !== null ||
                target.classList.contains('interactive') ||
                window.getComputedStyle(target).cursor === 'pointer';

            const isText =
                target.tagName.toLowerCase() === 'p' ||
                target.tagName.toLowerCase() === 'span' ||
                target.tagName.toLowerCase() === 'h1' ||
                target.tagName.toLowerCase() === 'h2' ||
                target.tagName.toLowerCase() === 'h3' ||
                target.tagName.toLowerCase() === 'h4' ||
                target.tagName.toLowerCase() === 'h5' ||
                target.tagName.toLowerCase() === 'h6' ||
                target.tagName.toLowerCase() === 'input' ||
                target.tagName.toLowerCase() === 'textarea';

            if (isPointer) {
                setHoverState('pointer');
            } else if (isText) {
                setHoverState('text');
            } else {
                setHoverState('default');
            }
        };

        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseover', onMouseOver);

        // Animation loop for smooth follower
        let animationFrameId: number;

        const animate = () => {
            // Linear interpolation (lerp) for smooth following
            // Increasing the factor (0.15) makes it faster, decreasing makes it more "floaty"
            const dx = mousePosition.current.x - position.current.x;
            const dy = mousePosition.current.y - position.current.y;

            position.current.x += dx * 0.15;
            position.current.y += dy * 0.15;

            if (followerRef.current) {
                // IMPORTANT: We must include the centering translate inside the transform string
                // because setting style.transform overwrites the class-based transforms.
                followerRef.current.style.transform = `translate3d(${position.current.x}px, ${position.current.y}px, 0) translate(-50%, -50%)`;
            }

            animationFrameId = requestAnimationFrame(animate);
        };

        animate();

        return () => {
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseover', onMouseOver);
            cancelAnimationFrame(animationFrameId);
        };
    }, []);

    return (
        <>
            {/* Main tiny dot - precise pointer. Visible now. */}
            <div
                ref={cursorRef}
                className="fixed top-0 left-0 w-2 h-2 bg-black rounded-full pointer-events-none z-[9999] -mt-1 -ml-1 hidden md:block"
            />

            {/* Smooth follower ring - Hollow Black Circle */}
            <div
                ref={followerRef}
                // Removed -translate-x-1/2 -translate-y-1/2 class because we handle it in JS now to avoid overwrite issues
                // Changed transition-all to transition-properties to avoid conflicts with JS transform updates
                className="fixed top-0 left-0 rounded-full pointer-events-none z-[9998] transition-[width,height,opacity,border-color] duration-300 ease-out hidden md:block"
                style={{
                    width: hoverState === 'pointer' ? '50px' : '32px',
                    height: hoverState === 'pointer' ? '50px' : '32px',
                    border: '1.5px solid rgba(0, 0, 0, 0.8)', // Black border, slightly transparent
                    background: 'transparent',
                    // Initial transform with centering
                    transform: `translate3d(${position.current.x}px, ${position.current.y}px, 0) translate(-50%, -50%)`
                }}
            />
        </>
    );
}
