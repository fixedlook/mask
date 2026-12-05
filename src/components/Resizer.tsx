import React from 'react';

/**
 * Thin draggable splitter. `axis="x"` resizes a panel to the *left* of it (vertical bar),
 * `axis="y"` resizes a panel *below* it (horizontal bar).
 */
export default function Resizer({
  axis,
  onMove,
  title,
}: {
  axis: 'x' | 'y';
  onMove: (clientPos: number) => void;
  title?: string;
}) {
  const [active, setActive] = React.useState(false);

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setActive(true);
    const move = (ev: PointerEvent) => onMove(axis === 'x' ? ev.clientX : ev.clientY);
    const up = () => {
      setActive(false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <div
      onPointerDown={onPointerDown}
      title={title ?? 'Drag to resize'}
      className={`group relative z-30 flex flex-none items-center justify-center ${
        axis === 'x' ? 'w-[5px] cursor-col-resize' : 'h-[5px] w-full cursor-row-resize'
      } ${active ? 'bg-[#2962ff]/70' : 'hover:bg-[#2962ff]/40'}`}
    >
      <div
        className={`rounded-full bg-[#363a45] opacity-60 transition-opacity group-hover:opacity-100 ${
          axis === 'x' ? 'h-8 w-[2px]' : 'h-[2px] w-8'
        }`}
      />
    </div>
  );
}
