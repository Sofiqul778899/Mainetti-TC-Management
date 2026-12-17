import React, { useState } from 'react';
import {
  GripVertical,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Check,
  X,
  SlidersHorizontal,
  Search,
  ChevronsUp,
  ChevronsDown,
  Eye,
  EyeOff,
} from 'lucide-react';

export interface ColumnDef {
  id: string;
  label: string;
  fixed?: boolean;
}

interface ColumnReorderModalProps {
  isOpen: boolean;
  onClose: () => void;
  columns: ColumnDef[];
  columnOrder: string[];
  hiddenColumns?: string[];
  onReorder: (newOrder: string[]) => void;
  onToggleVisibility?: (colId: string) => void;
  onShowAll?: () => void;
  onReset: () => void;
  title?: string;
}

export const ColumnReorderModal: React.FC<ColumnReorderModalProps> = ({
  isOpen,
  onClose,
  columns,
  columnOrder,
  hiddenColumns = [],
  onReorder,
  onToggleVisibility,
  onShowAll,
  onReset,
  title = 'Configure Table Columns',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [targetId, setTargetId] = useState<string | null>(null);

  if (!isOpen) return null;

  const hiddenSet = new Set(hiddenColumns);
  const visibleCount = columns.filter((c) => !hiddenSet.has(c.id)).length;

  // Map columns according to current columnOrder
  const columnMap = new Map(columns.map((c) => [c.id, c]));
  const currentOrderedCols = columnOrder
    .map((id) => columnMap.get(id))
    .filter(Boolean) as ColumnDef[];

  // Append any columns not in order list
  columns.forEach((c) => {
    if (!columnOrder.includes(c.id)) {
      currentOrderedCols.push(c);
    }
  });

  const moveColumn = (id: string, direction: 'up' | 'down' | 'top' | 'bottom') => {
    const idx = columnOrder.indexOf(id);
    if (idx === -1) return;

    let targetIdx = idx;
    if (direction === 'up') targetIdx = idx - 1;
    if (direction === 'down') targetIdx = idx + 1;
    if (direction === 'top') targetIdx = 0;
    if (direction === 'bottom') targetIdx = columnOrder.length - 1;

    if (targetIdx < 0 || targetIdx >= columnOrder.length || targetIdx === idx) return;

    const newOrder = [...columnOrder];
    const [moved] = newOrder.splice(idx, 1);
    newOrder.splice(targetIdx, 0, moved);
    onReorder(newOrder);
  };

  const handleDragStart = (e: React.DragEvent, id: string) => {
    e.dataTransfer.setData('text/plain', id);
    setDraggedId(id);
  };

  const handleDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    if (draggedId && draggedId !== id) {
      setTargetId(id);
    }
  };

  const handleDrop = (e: React.DragEvent, dropId: string) => {
    e.preventDefault();
    const srcId = e.dataTransfer.getData('text/plain') || draggedId;
    if (srcId && srcId !== dropId) {
      const srcIdx = columnOrder.indexOf(srcId);
      const dropIdx = columnOrder.indexOf(dropId);
      if (srcIdx !== -1 && dropIdx !== -1) {
        const newOrder = [...columnOrder];
        const [moved] = newOrder.splice(srcIdx, 1);
        newOrder.splice(dropIdx, 0, moved);
        onReorder(newOrder);
      }
    }
    setDraggedId(null);
    setTargetId(null);
  };

  const filteredCols = currentOrderedCols.filter((col) =>
    col.label.toLowerCase().includes(searchQuery.toLowerCase().trim())
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 font-sans animate-in fade-in duration-150"
    >
      <div className="bg-white rounded-lg shadow-2xl border border-slate-200 w-full max-w-lg flex flex-col max-h-[85vh] overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 py-3 bg-[#0b1b3d] text-white flex items-center justify-between border-b border-blue-900">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-blue-600/50 rounded text-blue-200">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider">{title}</h3>
              <p className="text-[10px] text-slate-300">
                Admin global layout · Hide, show, or reorder columns for all users
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close column configuration"
            className="p-1 text-slate-300 hover:text-white rounded hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body & Search */}
        <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[160px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search column name..."
              aria-label="Search column name"
              className="w-full text-xs pl-8 pr-2 py-1 bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-600 font-sans"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onShowAll && hiddenSet.size > 0 && (
              <button
                type="button"
                onClick={onShowAll}
                className="px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded shadow-2xs transition-colors cursor-pointer flex items-center gap-1"
                title="Show all hidden columns"
              >
                <Eye className="w-3 h-3 text-emerald-700" />
                <span>Show All</span>
              </button>
            )}
            <button
              type="button"
              onClick={onReset}
              className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded shadow-2xs transition-colors cursor-pointer flex items-center gap-1"
              title="Reset to default column order and visibility"
            >
              <RotateCcw className="w-3 h-3 text-slate-500" />
              <span>Reset Default</span>
            </button>
          </div>
        </div>

        {/* Column List */}
        <div className="p-3 overflow-y-auto space-y-1.5 flex-1 bg-slate-100/60">
          {filteredCols.map((col) => {
            const actualIndex = columnOrder.indexOf(col.id);
            const isFirst = actualIndex === 0;
            const isLast = actualIndex === columnOrder.length - 1;
            const isDragging = draggedId === col.id;
            const isDropTarget = targetId === col.id;
            const isHidden = hiddenSet.has(col.id);
            const disableHide = !isHidden && visibleCount <= 1;

            return (
              <div
                key={col.id}
                draggable={!col.fixed}
                onDragStart={(e) => handleDragStart(e, col.id)}
                onDragOver={(e) => handleDragOver(e, col.id)}
                onDrop={(e) => handleDrop(e, col.id)}
                onDragEnd={() => {
                  setDraggedId(null);
                  setTargetId(null);
                }}
                className={`flex items-center justify-between p-2 rounded border text-xs transition-all ${
                  isDragging
                    ? 'opacity-40 border-blue-400 bg-blue-50'
                    : isDropTarget
                    ? 'border-blue-500 ring-2 ring-blue-300 bg-blue-50/80'
                    : isHidden
                    ? 'bg-slate-100/90 border-slate-200 text-slate-500'
                    : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-2xs'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 p-0.5 ${
                      col.fixed ? 'opacity-30 cursor-not-allowed' : ''
                    }`}
                  >
                    <GripVertical className="w-4 h-4" />
                  </div>

                  <span className="font-mono text-[10px] font-bold text-slate-400 w-5 text-center shrink-0">
                    {actualIndex + 1}.
                  </span>

                  <span
                    className={`font-semibold text-xs truncate ${
                      isHidden ? 'line-through text-slate-400' : 'text-slate-800'
                    }`}
                  >
                    {col.label}
                  </span>

                  {col.fixed && (
                    <span className="text-[9px] bg-slate-100 text-slate-500 px-1 py-0.2 rounded font-mono">
                      Fixed
                    </span>
                  )}
                </div>

                {/* Visibility & Reorder Action Controls */}
                {!col.fixed && (
                  <div className="flex items-center gap-1 shrink-0">
                    {onToggleVisibility && (
                      <button
                        type="button"
                        disabled={disableHide}
                        aria-pressed={!isHidden}
                        aria-label={isHidden ? `Show ${col.label} column` : `Hide ${col.label} column`}
                        onClick={() => onToggleVisibility(col.id)}
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded border transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          isHidden
                            ? 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                        }`}
                        title={
                          disableHide
                            ? 'At least one column must remain visible'
                            : isHidden
                            ? 'Click to show column'
                            : 'Click to hide column'
                        }
                      >
                        {isHidden ? (
                          <>
                            <EyeOff className="w-3 h-3 text-slate-500" />
                            <span>Hidden</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3 h-3 text-emerald-700" />
                            <span>Visible</span>
                          </>
                        )}
                      </button>
                    )}

                    <div className="flex items-center gap-0.5 border-l border-slate-200 pl-1">
                      <button
                        type="button"
                        disabled={isFirst}
                        onClick={() => moveColumn(col.id, 'top')}
                        aria-label={`Move ${col.label} to top`}
                        className="p-1 text-slate-400 hover:text-blue-900 disabled:opacity-20 hover:bg-slate-100 rounded cursor-pointer disabled:cursor-default"
                        title="Move to Top"
                      >
                        <ChevronsUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isFirst}
                        onClick={() => moveColumn(col.id, 'up')}
                        aria-label={`Move ${col.label} left`}
                        className="p-1 text-slate-600 hover:text-blue-900 disabled:opacity-20 hover:bg-slate-100 rounded cursor-pointer disabled:cursor-default"
                        title="Move Up (Left in table)"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() => moveColumn(col.id, 'down')}
                        aria-label={`Move ${col.label} right`}
                        className="p-1 text-slate-600 hover:text-blue-900 disabled:opacity-20 hover:bg-slate-100 rounded cursor-pointer disabled:cursor-default"
                        title="Move Down (Right in table)"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() => moveColumn(col.id, 'bottom')}
                        aria-label={`Move ${col.label} to bottom`}
                        className="p-1 text-slate-400 hover:text-blue-900 disabled:opacity-20 hover:bg-slate-100 rounded cursor-pointer disabled:cursor-default"
                        title="Move to Bottom"
                      >
                        <ChevronsDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Modal Footer */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <span className="text-[11px] text-slate-500 font-medium">
            {visibleCount} of {columns.length} columns visible
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-[#0b1b3d] hover:bg-[#132c5e] text-white text-xs font-bold rounded shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5 text-emerald-400" />
            <span>Apply Layout</span>
          </button>
        </div>
      </div>
    </div>
  );
};
