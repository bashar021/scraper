import React, { useRef, useState } from "react";
import type { ScraperBBox } from "@/types/scraper";

interface BoundingBoxOverlayProps {
  bbox: ScraperBBox | null;
  imageWidth: number | null;
  imageHeight: number | null;
  editable?: boolean;
  onUpdateBBox?: (newBBox: ScraperBBox | null) => void;
}

export const BoundingBoxOverlay: React.FC<BoundingBoxOverlayProps> = ({
  bbox,
  imageWidth,
  imageHeight,
  editable = false,
  onUpdateBBox,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPoint, setStartPoint] = useState<{ x: number; y: number } | null>(null);
  const [currentBox, setCurrentBox] = useState<ScraperBBox | null>(bbox);

  React.useEffect(() => {
    setCurrentBox(bbox);
  }, [bbox]);

  if (!imageWidth || !imageHeight) return null;

  // Calculate percentage coordinates relative to natural image dimensions
  const toPercent = (box: ScraperBBox) => {
    const left = (Math.min(box.x1, box.x2) / imageWidth) * 100;
    const top = (Math.min(box.y1, box.y2) / imageHeight) * 100;
    const width = (Math.abs(box.x2 - box.x1) / imageWidth) * 100;
    const height = (Math.abs(box.y2 - box.y1) / imageHeight) * 100;
    return { left, top, width, height };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!editable || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * imageWidth;
    const y = ((e.clientY - rect.top) / rect.height) * imageHeight;
    setIsDrawing(true);
    setStartPoint({ x, y });
    setCurrentBox({ x1: x, y1: y, x2: x, y2: y, label: "user" });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDrawing || !startPoint || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(imageWidth, ((e.clientX - rect.left) / rect.width) * imageWidth));
    const y = Math.max(0, Math.min(imageHeight, ((e.clientY - rect.top) / rect.height) * imageHeight));
    setCurrentBox({
      x1: Math.min(startPoint.x, x),
      y1: Math.min(startPoint.y, y),
      x2: Math.max(startPoint.x, x),
      y2: Math.max(startPoint.y, y),
      label: "user",
    });
  };

  const handleMouseUp = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    if (currentBox && onUpdateBBox) {
      if (Math.abs(currentBox.x2 - currentBox.x1) > 10 && Math.abs(currentBox.y2 - currentBox.y1) > 10) {
        onUpdateBBox(currentBox);
      }
    }
  };

  const activeBox = currentBox || bbox;

  return (
    <div
      ref={containerRef}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      className={`absolute inset-0 z-10 ${editable ? "cursor-crosshair" : "pointer-events-none"}`}
    >
      {activeBox && (
        (() => {
          const { left, top, width, height } = toPercent(activeBox);
          return (
            <div
              style={{
                left: `${left}%`,
                top: `${top}%`,
                width: `${width}%`,
                height: `${height}%`,
              }}
              className="absolute border-2 border-cyan-400 bg-cyan-400/20 rounded shadow-md pointer-events-auto flex items-start"
            >
              <span className="bg-cyan-500 text-slate-950 font-bold font-mono text-[9px] px-1 py-0.5 rounded-sm shadow select-none">
                {activeBox.label || "AI Target"}
              </span>
            </div>
          );
        })()
      )}
    </div>
  );
};
