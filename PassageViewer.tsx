import React, { useState } from 'react';
import { ContentParagraph } from '../types';

interface PassageViewerProps {
  title: string;
  paragraphs: ContentParagraph[];
  summary: string;
}

export const PassageViewer: React.FC<PassageViewerProps> = ({ title, paragraphs, summary }) => {
  const [showOntology, setShowOntology] = useState(false);

  return (
    <div className="h-full overflow-y-auto pr-4 serif leading-relaxed text-gray-800">
      <div className="mb-6 sticky top-0 bg-white/95 backdrop-blur z-10 pb-4 border-b border-gray-100">
        <h2 className="text-2xl font-bold text-center mb-2 text-gray-900">{title}</h2>
        <div className="flex justify-between items-center text-sm">
          <span className="bg-gray-100 text-gray-600 px-2 py-1 rounded">지문 요약: {summary}</span>
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input 
              type="checkbox" 
              checked={showOntology}
              onChange={(e) => setShowOntology(e.target.checked)}
              className="rounded text-indigo-600 focus:ring-indigo-500" 
            />
            <span className="text-indigo-600 font-medium font-sans">논리 구조 분석 보기</span>
          </label>
        </div>
      </div>

      <div className="space-y-6">
        {paragraphs.map((p) => (
          <div key={p.id} className="relative group">
            <p className="text-lg text-justify mb-2">
              <span className="text-xs text-gray-400 absolute -left-6 top-1 font-sans">{p.id}</span>
              {p.text}
            </p>
            {showOntology && (
              <div className="bg-indigo-50 border-l-4 border-indigo-400 p-3 rounded-r text-sm text-indigo-900 font-sans mt-2 animate-fadeIn">
                <strong className="block text-xs uppercase text-indigo-500 mb-1">Ontology Analysis</strong>
                {p.ontology_analysis}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
