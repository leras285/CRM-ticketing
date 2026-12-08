"use client";

import { useRef } from "react";

export default function SignaturePad({
  value,
  onChange,
}: {
  value: string;
  onChange: (signature: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  function getPoint(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const bounds = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * canvas.width,
      y: ((event.clientY - bounds.top) / bounds.height) * canvas.height,
    };
  }

  function startDrawing(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    const point = getPoint(event);
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !point) return;

    canvas.setPointerCapture(event.pointerId);
    context.beginPath();
    context.moveTo(point.x, point.y);
    context.lineWidth = 3;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "#263c31";
  }

  function draw(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!event.buttons) return;
    const point = getPoint(event);
    const context = canvasRef.current?.getContext("2d");
    if (!point || !context) return;
    context.lineTo(point.x, point.y);
    context.stroke();
  }

  function finishDrawing() {
    const canvas = canvasRef.current;
    if (canvas) onChange(canvas.toDataURL("image/png"));
  }

  function clearSignature() {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
    onChange("");
  }

  return (
    <div className="signature-field">
      <div className="signature-canvas-wrap">
        <canvas
          aria-label="Firma del cliente"
          height={180}
          onPointerDown={startDrawing}
          onPointerMove={draw}
          onPointerUp={finishDrawing}
          ref={canvasRef}
          width={600}
        />
        {!value && <span className="signature-placeholder">Firma aquí</span>}
      </div>
      <div className="signature-actions">
        <span>Firma del cliente (opcional)</span>
        <button className="text-button" onClick={clearSignature} type="button">
          Borrar firma
        </button>
      </div>
      <input name="signature_data" type="hidden" value={value} />
    </div>
  );
}
