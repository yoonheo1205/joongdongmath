
import React, { useState } from 'react';
import { Question } from '../types';

interface QuestionViewerProps {
  questions: Question[];
}

export const QuestionViewer: React.FC<QuestionViewerProps> = ({ questions }) => {
  const [showAnswers, setShowAnswers] = useState(false);

  return (
    <div className="h-full overflow-y-auto pr-2">
      <div className="flex justify-end mb-6 sticky top-0 bg-white/95 backdrop-blur z-10 py-3 border-b border-gray-100 no-print">
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <div className="relative inline-block w-10 mr-2 align-middle select-none transition duration-200 ease-in">
            <input 
              type="checkbox" 
              checked={showAnswers}
              onChange={(e) => setShowAnswers(e.target.checked)}
              className="toggle-checkbox absolute block w-6 h-6 rounded-full bg-white border-4 appearance-none cursor-pointer border-gray-300 checked:right-0 checked:border-green-400"
              style={{ right: showAnswers ? '0' : 'auto', left: showAnswers ? 'auto' : '0' }}
            />
            <label className={`toggle-label block overflow-hidden h-6 rounded-full cursor-pointer ${showAnswers ? 'bg-green-400' : 'bg-gray-300'}`}></label>
          </div>
          <span className={`font-medium ${showAnswers ? 'text-green-600' : 'text-gray-500'}`}>
            정답 및 해설 {showAnswers ? '숨기기' : '보기'}
          </span>
        </label>
      </div>

      <div className="space-y-12 pb-10">
        {questions.map((q) => (
          <div key={q.id} className="border-b border-gray-200 pb-8 last:border-0 break-inside-avoid">
            <div className="flex items-start gap-3 mb-3">
              <span className="font-bold text-lg min-w-[24px] text-black">{q.id}.</span>
              <div className="w-full">
                <p className="font-bold text-lg leading-snug mb-1 text-black">{q.question_text}</p>
                <div className="flex gap-2 text-xs text-gray-400 font-mono mb-3">
                  <span className="border px-1 rounded">{q.type}</span>
                  <span className="border px-1 rounded">{q.curriculum_code}</span>
                </div>
                
                {q.box_content && (
                  <div className="border border-gray-800 p-4 my-4 rounded-sm bg-white font-serif text-sm leading-relaxed whitespace-pre-wrap text-black">
                    {q.box_content}
                  </div>
                )}

                <div className="space-y-2 mt-4">
                  {/* Robust handling for missing options */}
                  {q.options && q.options.length > 0 ? (
                    q.options.map((opt) => (
                      <div 
                        key={opt.num} 
                        className={`
                          p-3 rounded-lg text-sm transition-colors border
                          ${showAnswers && opt.is_correct ? 'bg-green-50 border-green-200' : 'bg-white border-transparent hover:bg-gray-50'}
                        `}
                      >
                        <div className="flex gap-3">
                          <div className={`
                            w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0
                            ${showAnswers && opt.is_correct ? 'bg-green-500 text-white' : 'bg-gray-100 text-gray-700'}
                          `}>
                            {opt.num}
                          </div>
                          <div className="flex-1">
                            <p className={`leading-6 ${showAnswers && opt.is_correct ? 'font-medium text-green-900' : 'text-gray-900'}`}>
                              {opt.text}
                            </p>
                            {showAnswers && (
                              <p className="mt-1 text-xs text-gray-500 pl-1 border-l-2 border-gray-200">
                                분석: {opt.analysis}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-red-500 text-sm italic p-2 bg-red-50 rounded">
                      ⚠ 선택지 데이터가 생성되지 않았습니다.
                    </div>
                  )}
                </div>

                {showAnswers && (
                  <div className="mt-6 bg-gray-50 p-4 rounded-lg border border-gray-200 text-sm">
                    <strong className="block text-gray-900 mb-2">💡 출제 의도 및 해설</strong>
                    <p className="text-gray-700 leading-relaxed">{q.explanation}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
