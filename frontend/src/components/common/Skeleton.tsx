import React from 'react';

export const CardSkeleton: React.FC<{ count?: number }> = ({ count = 3 }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="bg-white rounded-2xl border border-[#E8E7EF] p-4 space-y-3 skeleton-shimmer"
      >
        <div className="aspect-video w-full rounded-xl bg-[#F7F7FA]" />
        <div className="h-4 w-3/4 rounded bg-[#F7F7FA]" />
        <div className="h-3 w-1/2 rounded bg-[#F7F7FA]" />
        <div className="pt-2 border-t border-[#E8E7EF] flex justify-between">
          <div className="h-6 w-20 rounded-lg bg-[#F7F7FA]" />
          <div className="h-6 w-16 rounded-lg bg-[#F7F7FA]" />
        </div>
      </div>
    ))}
  </div>
);

export const MetricSkeleton: React.FC = () => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
    {Array.from({ length: 4 }).map((_, i) => (
      <div
        key={i}
        className="bg-white rounded-2xl border border-[#E8E7EF] p-5 space-y-2.5 skeleton-shimmer"
      >
        <div className="h-3 w-24 rounded bg-[#F7F7FA]" />
        <div className="h-7 w-16 rounded bg-[#F7F7FA]" />
        <div className="h-3 w-32 rounded bg-[#F7F7FA]" />
      </div>
    ))}
  </div>
);
