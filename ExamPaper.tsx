
import React from 'react';
import { ExamData } from '../types';

interface ExamPaperProps {
  data: ExamData;
}

export const ExamPaper: React.FC<ExamPaperProps> = ({ data }) => {
  return (
    <div id="exam-paper-container" className="exam-paper p-8 text-black bg-white box-border">
      {/* Header */}
      <div className="border-b-2 border-black pb-2 mb-4 flex justify-between items-end font-serif">
        <div className="text-sm">제 1 교시</div>
        <div className="text-3xl font-bold tracking-widest">국어 영역</div>
        <div className="text-sm border border-black px-4 py-1 rounded-full">홀수형</div>
      </div>

      <div className="exam-columns h-full text-justify leading-relaxed font-serif text-[10.5pt]">
        {/* Left Column: Passage */}
        <div className="break-inside-avoid mb-6">
          <h3 className="font-bold mb-2 text-sm">[지문] {data.passage.title}</h3>
          <div className="space-y-4">
            {data.passage.content_paragraphs.map((p) => (
              <p key={p.id} className="indent-2">
                {/* Rendering logic to handle markers if embedded in text */}
                <span className="text-xs align-top mr-1 text-gray-500 opacity-50 select-none">
                  {p.id}
                </span>
                {p.text}
              </p>
            ))}
          </div>
        </div>

        {/* Right Column: Questions */}
        <div className="space-y-8">
          {data.questions.map((q, idx) => (
            <div key={q.id} className="break-inside-avoid">
              <div className="flex gap-1 mb-2">
                <span className="font-bold text-lg">{idx + 1}.</span>
                <span className="font-medium">{q.question_text}</span>
              </div>

              {q.box_content && (
                <div className="border border-black p-3 my-2 text-sm leading-relaxed whitespace-pre-wrap">
                  {q.box_content}
                </div>
              )}

              <div className="mt-2 space-y-1 text-sm pl-4">
                {q.options && q.options.map((opt) => (
                  <div key={opt.num} className="flex gap-2">
                    <span className="rounded-full border border-black w-5 h-5 flex items-center justify-center text-[10px] shrink-0">
                      {opt.num}
                    </span>
                    <span>{opt.text}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      
      {/* Footer */}
      <div className="mt-8 text-center text-xs text-gray-500 border-t border-gray-300 pt-2">
        이 문제지에 관한 저작권은 한국교육과정평가원에 있습니다.
      </div>
    </div>
  );
};
