
import React, { useState } from 'react';
import { SAMPLE_TEXT } from './constants';
import { ExamData, Difficulty, PassageStructure, PassageType, QuestionType, EvaluationCriteria, ReferenceDocument, QuestionConfig, ReferencePassage } from './types';
import { generateExam, analyzeExam, AVAILABLE_MODELS } from './services/aiService';
import { extractTextFromPdf } from './services/pdfService';
import { Button } from './components/Button';
import { PassageViewer } from './components/PassageViewer';
import { QuestionViewer } from './components/QuestionViewer';
import { ExamPaper } from './components/ExamPaper';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

const App: React.FC = () => {
  const [mode, setMode] = useState<'GENERATION' | 'ANALYSIS'>('GENERATION');
  const [loading, setLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [examData, setExamData] = useState<ExamData | null>(null);
  const [showPreview, setShowPreview] = useState(false); // Toggle for Exam Paper Preview
  
  // Generation Settings
  const [topic, setTopic] = useState('');
  const [topicMode, setTopicMode] = useState<'SELECT' | 'CUSTOM'>('SELECT');
  const [passageType, setPassageType] = useState<PassageType>('단독 지문');
  const [passageDifficulty, setPassageDifficulty] = useState<Difficulty>('High');
  const [passageCharCount, setPassageCharCount] = useState<number>(2000);
  const [passageParagraphCount, setPassageParagraphCount] = useState<number>(5);
  const [difficulty, setDifficulty] = useState<Difficulty>('High');
  const [structures, setStructures] = useState<PassageStructure[]>(['PS(문제-해결)']);
  const [selectedQTypes, setSelectedQTypes] = useState<QuestionType[]>(['사실적 이해', '추론적 이해']);
  const [selectedCriteria, setSelectedCriteria] = useState<EvaluationCriteria[]>(['내용 일치', '핵심 논지']);
  const [selectedModels, setSelectedModels] = useState<string[]>(['gemini-2.5-flash']);
  const [referenceDocs, setReferenceDocs] = useState<ReferenceDocument[]>([]);
  const [referencePassage, setReferencePassage] = useState<ReferencePassage | null>(null);
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [questionConfigs, setQuestionConfigs] = useState<QuestionConfig[]>(() => {
    // 기본값: 5개 문제, 각각 기본 설정
    return Array(5).fill(null).map(() => ({
      difficulty: 'High' as Difficulty,
      questionType: '사실적 이해' as QuestionType,
      evaluationCriteria: ['내용 일치'] as EvaluationCriteria[]
    }));
  });

  // Analysis State
  const [analysisText, setAnalysisText] = useState(SAMPLE_TEXT);

  const predefinedTopics = [
    '인문', '사회', '과학', 
    '기술', '예술', '경제', '융합'
  ];

  const predefinedStructures: PassageStructure[] = [
    '통념 반박', 'PS(문제-해결)', '이항 대립', '통시적', '사실 전달', '과정 서술'
  ];

  const availableModels = AVAILABLE_MODELS.map(m => m.modelId);

  const handleGenerate = async () => {
    setLoading(true);
    setLoadingMessage('문항 설계를 위한 논리 구조 생성 중...\n(난이도와 스타일에 따라 시간이 소요될 수 있습니다)');
    setExamData(null);
    try {
      const data = await generateExam({ 
        topic: topic || '랜덤 주제 (경제/법률/철학 중 택1)', 
        difficulty, 
        structure: structures,
        passageType,
        questionTypes: selectedQTypes,
        evaluationCriteria: selectedCriteria,
        referenceDocs: referenceDocs.length > 0 ? referenceDocs : undefined,
        referencePassage: referencePassage || undefined,
        models: selectedModels.length > 0 ? selectedModels : ['gemini-2.5-flash'],
        passageCharCount,
        passageParagraphCount,
        questionCount,
        questionConfigs: questionConfigs.length > 0 ? questionConfigs : undefined
      });
      setExamData(data);
    } catch (error) {
      console.error(error);
      alert("생성 실패: API 응답을 처리하는 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyze = async () => {
    if (!analysisText.trim()) return;
    setLoading(true);
    setLoadingMessage('텍스트 온톨로지 및 논리 구조 분석 중...');
    setExamData(null);
    try {
      const data = await analyzeExam(analysisText, selectedModels.length > 0 ? selectedModels : ['gemini-2.5-flash']);
      setExamData(data);
    } catch (error) {
      alert("분석 실패: 텍스트를 확인해주세요.");
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: 'ANALYSIS' | 'GENERATION') => {
    if (!e.target.files) return;
    
    const files = Array.from(e.target.files) as File[];
    
    setLoading(true);
    setLoadingMessage(`${files.length}개의 문서 처리 중...${files.some(f => f.type === 'application/pdf') ? ' (OCR 사용 가능)' : ''}`);

    try {
      if (target === 'ANALYSIS') {
        const file = files[0];
        if (file.type === 'application/pdf') {
          const doc = await extractTextFromPdf(file);
          setAnalysisText(doc.text);
        } else {
          const text = await file.text();
          setAnalysisText(text);
        }
      } else {
        const newDocs: ReferenceDocument[] = [];
        for (const file of files) {
          if (file.type === 'application/pdf') {
            const doc = await extractTextFromPdf(file);
            newDocs.push(doc);
          } else {
            const text = await file.text();
            newDocs.push({
              name: file.name,
              text,
              charCount: text.length,
              paragraphCount: text.split(/\n\s*\n/).length
            });
          }
        }
        setReferenceDocs(prev => [...prev, ...newDocs]);
      }
    } catch (err) {
      console.error(err);
      alert("파일 처리 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const toggleSelection = <T extends string>(item: T, list: T[], setList: (l: T[]) => void) => {
    if (list.includes(item)) {
      setList(list.filter(i => i !== item));
    } else {
      setList([...list, item]);
    }
  };

  const removeReferenceDoc = (index: number) => {
    setReferenceDocs(prev => prev.filter((_, i) => i !== index));
  };

  const handleReferencePassageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    
    const file = e.target.files[0];
    
    setLoading(true);
    setLoadingMessage('참조 지문 처리 중...');

    try {
      let text = '';
      if (file.type === 'application/pdf') {
        const doc = await extractTextFromPdf(file);
        text = doc.text;
      } else {
        text = await file.text();
      }

      setReferencePassage({
        text,
        charCount: text.length,
        paragraphCount: text.split(/\n\s*\n/).filter(p => p.trim().length > 0).length
      });
    } catch (err) {
      console.error(err);
      alert("참조 지문 처리 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const exportToJson = () => {
    if (!examData) return;
    const jsonString = JSON.stringify(examData, null, 2);
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `exam_${examData.metadata.topic}_${new Date().getTime()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const downloadPdf = async () => {
    const input = document.getElementById('exam-paper-container');
    if (!input) {
      alert("PDF 생성 오류: 미리보기 요소를 찾을 수 없습니다. '시험지 미리보기'를 먼저 활성화해주세요.");
      setShowPreview(true); // Auto-open preview if needed
      return;
    }

    setLoading(true);
    setLoadingMessage("PDF 변환 중...");

    try {
      const canvas = await html2canvas(input, {
        scale: 2, // Improve resolution
        useCORS: true,
        logging: false
      });
      
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const imgWidth = 210;
      const pageHeight = 297;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }
      
      pdf.save(`exam_${examData?.metadata.topic || 'output'}.pdf`);
    } catch (err) {
      console.error(err);
      alert("PDF 생성 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-screen w-full bg-gray-900 text-gray-100 overflow-hidden font-sans">
      {/* Dark Sidebar Controls */}
      <aside className="w-96 bg-gray-900 border-r border-gray-700 flex-shrink-0 flex flex-col z-20 shadow-xl overflow-hidden no-print">
        <div className="p-6 border-b border-gray-700 bg-gray-900">
          <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-purple-400">
            AI Exam Architect
          </h1>
          <p className="text-xs text-gray-400 mt-1">CSAT & LEET Logic Engine</p>
        </div>

        <div className="flex p-2 gap-1 bg-gray-800 m-4 rounded-lg border border-gray-700">
          <button
            onClick={() => setMode('GENERATION')}
            className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-all ${
              mode === 'GENERATION' ? 'bg-indigo-600 text-white shadow-lg' : 'text-gray-400 hover:text-gray-200 hover:bg-gray-700'
            }`}
          >
            생성 모드
          </button>
          <button
            onClick={() => setMode('ANALYSIS')}
            className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-all ${
              mode === 'ANALYSIS' ? 'bg-indigo-600 text-white shadow-lg' : 'text-gray-400 hover:text-gray-200 hover:bg-gray-700'
            }`}
          >
            분석 모드
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-2 space-y-8 scrollbar-thin scrollbar-thumb-gray-700">
          {mode === 'GENERATION' ? (
            <>
              {/* Passage Settings Group */}
              <section className="space-y-4">
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider border-b border-gray-700 pb-2">지문 설정 (Passage)</h3>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-300">주제 (Topic)</label>
                  <div className="flex gap-2 text-xs mb-2">
                    <button 
                      onClick={() => setTopicMode('SELECT')}
                      className={`px-2 py-1 rounded ${topicMode === 'SELECT' ? 'bg-indigo-500 text-white' : 'bg-gray-700 text-gray-400'}`}
                    >
                      선택
                    </button>
                    <button 
                      onClick={() => setTopicMode('CUSTOM')}
                      className={`px-2 py-1 rounded ${topicMode === 'CUSTOM' ? 'bg-indigo-500 text-white' : 'bg-gray-700 text-gray-400'}`}
                    >
                      직접 입력
                    </button>
                  </div>
                  
                  {topicMode === 'SELECT' ? (
                    <select
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                    >
                      <option value="">주제 선택 (랜덤)</option>
                      {predefinedTopics.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder="예: 양자역학, 민법, 칸트 철학"
                      className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-500"
                    />
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-sm font-medium text-gray-300">지문 유형</label>
                  <select
                    value={passageType}
                    onChange={(e) => setPassageType(e.target.value as PassageType)}
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white text-xs focus:ring-indigo-500"
                  >
                    <option value="단독 지문">단독 지문</option>
                    <option value="가/나 형(주제 통합)">가/나 형(주제 통합)</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-300">지문 전체 난이도</label>
                  <div className="grid grid-cols-4 gap-1">
                    {(['Top', 'High', 'Mid', 'Low'] as Difficulty[]).map((lev) => (
                      <button
                        key={lev}
                        onClick={() => setPassageDifficulty(lev)}
                        className={`py-1 text-xs rounded border transition-colors ${
                          passageDifficulty === lev 
                            ? 'bg-indigo-600 border-indigo-500 text-white' 
                            : 'bg-gray-800 border-gray-600 text-gray-400 hover:bg-gray-700'
                        }`}
                      >
                        {lev}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-300">지문 대략적인 글자수</label>
                  <input
                    type="number"
                    value={passageCharCount}
                    onChange={(e) => setPassageCharCount(parseInt(e.target.value) || 2000)}
                    min="500"
                    max="10000"
                    step="100"
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  />
                  <p className="text-xs text-gray-500">500 ~ 10,000자</p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-300">지문 문단 개수</label>
                  <input
                    type="number"
                    value={passageParagraphCount}
                    onChange={(e) => setPassageParagraphCount(parseInt(e.target.value) || 5)}
                    min="2"
                    max="20"
                    step="1"
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  />
                  <p className="text-xs text-gray-500">2 ~ 20문단</p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-300">지문 구조 (복수 선택)</label>
                  <div className="flex flex-wrap gap-2">
                    {predefinedStructures.map((s) => (
                      <button
                        key={s}
                        onClick={() => toggleSelection(s, structures, setStructures)}
                        className={`px-2 py-1 text-xs rounded-full border transition-all ${
                          structures.includes(s)
                            ? 'bg-purple-900/50 border-purple-500 text-purple-200'
                            : 'bg-gray-800 border-gray-700 text-gray-500 hover:border-gray-500'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-300 flex justify-between items-center">
                    스타일 참조 문서 ({referenceDocs.length})
                  </label>
                  
                  {referenceDocs.map((doc, idx) => (
                    <div key={idx} className="flex items-center justify-between bg-gray-800 p-2 rounded border border-gray-700">
                      <span className="text-xs text-gray-300 truncate max-w-[200px]">{doc.name}</span>
                      <button 
                        onClick={() => removeReferenceDoc(idx)}
                        className="text-red-400 hover:text-red-300 text-xs px-2"
                      >
                        ✕
                      </button>
                    </div>
                  ))}

                  <div className="flex gap-2">
                    <input 
                      type="file" 
                      accept=".pdf,.txt" 
                      multiple
                      onChange={(e) => handleFileUpload(e, 'GENERATION')}
                      className="hidden" 
                      id="gen-file-upload"
                    />
                    <label 
                      htmlFor="gen-file-upload" 
                      className="flex-1 px-3 py-2 bg-gray-800 border border-gray-600 border-dashed rounded-md text-gray-400 text-xs text-center cursor-pointer hover:bg-gray-700 hover:text-white transition-colors"
                    >
                      + 문서 추가 (PDF/TXT)
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-300">참조 지문 (내용 및 구성 반영)</label>
                  
                  {referencePassage && (
                    <div className="bg-gray-800 p-3 rounded border border-gray-700">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs text-gray-300">참조 지문 첨부됨</span>
                        <button 
                          onClick={() => setReferencePassage(null)}
                          className="text-red-400 hover:text-red-300 text-xs px-2"
                        >
                          ✕ 제거
                        </button>
                      </div>
                      <p className="text-xs text-gray-400">
                        {referencePassage.charCount}자, {referencePassage.paragraphCount}문단
                      </p>
                      <p className="text-xs text-gray-500 mt-2 line-clamp-3">
                        {referencePassage.text.slice(0, 200)}...
                      </p>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <input 
                      type="file" 
                      accept=".pdf,.txt" 
                      onChange={(e) => handleReferencePassageUpload(e)}
                      className="hidden" 
                      id="ref-passage-upload"
                    />
                    <label 
                      htmlFor="ref-passage-upload" 
                      className="flex-1 px-3 py-2 bg-gray-800 border border-gray-600 border-dashed rounded-md text-gray-400 text-xs text-center cursor-pointer hover:bg-gray-700 hover:text-white transition-colors"
                    >
                      {referencePassage ? '참조 지문 변경' : '+ 참조 지문 첨부 (PDF/TXT)'}
                    </label>
                  </div>
                </div>
              </section>

              {/* AI Model Settings Group */}
              <section className="space-y-4">
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider border-b border-gray-700 pb-2">AI 모델 설정</h3>
                
                <div className="space-y-3">
                  <label className="text-sm font-medium text-gray-300">AI 모델 (복수 선택)</label>
                  
                  {['google', 'openai', 'anthropic'].map((provider) => {
                    const providerModels = AVAILABLE_MODELS.filter(m => m.provider === provider);
                    if (providerModels.length === 0) return null;
                    
                    return (
                      <div key={provider} className="space-y-1">
                        <label className="text-xs text-gray-400 uppercase">
                          {provider === 'google' ? 'Google' : provider === 'openai' ? 'OpenAI' : 'Anthropic'}
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {providerModels.map((modelInfo) => (
                            <button
                              key={modelInfo.modelId}
                              onClick={() => toggleSelection(modelInfo.modelId, selectedModels, setSelectedModels)}
                              className={`px-2 py-1 text-xs rounded-full border transition-all ${
                                selectedModels.includes(modelInfo.modelId)
                                  ? 'bg-blue-900/50 border-blue-500 text-blue-200'
                                  : 'bg-gray-800 border-gray-700 text-gray-500 hover:border-gray-500'
                              }`}
                              title={modelInfo.displayName}
                            >
                              {modelInfo.displayName}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Question Settings Group */}
              <section className="space-y-4">
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider border-b border-gray-700 pb-2">문제 설정 (Question)</h3>
                
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-300">문제 개수</label>
                  <input
                    type="number"
                    value={questionCount}
                    onChange={(e) => {
                      const count = parseInt(e.target.value) || 5;
                      setQuestionCount(count);
                      // 문제 개수가 변경되면 설정 배열도 조정
                      const newConfigs = Array(count).fill(null).map((_, idx) => 
                        questionConfigs[idx] || {
                          difficulty: 'High' as Difficulty,
                          questionType: '사실적 이해' as QuestionType,
                          evaluationCriteria: ['내용 일치'] as EvaluationCriteria[]
                        }
                      );
                      setQuestionConfigs(newConfigs);
                    }}
                    min="1"
                    max="20"
                    step="1"
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  />
                  <p className="text-xs text-gray-500">1 ~ 20문제</p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-300">전체 난이도 (기본값)</label>
                  <div className="grid grid-cols-4 gap-1">
                    {(['Top', 'High', 'Mid', 'Low'] as Difficulty[]).map((lev) => (
                      <button
                        key={lev}
                        onClick={() => setDifficulty(lev)}
                        className={`py-1 text-xs rounded border transition-colors ${
                          difficulty === lev 
                            ? 'bg-indigo-600 border-indigo-500 text-white' 
                            : 'bg-gray-800 border-gray-600 text-gray-400 hover:bg-gray-700'
                        }`}
                      >
                        {lev}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-4 border-t border-gray-700 pt-4">
                  <label className="text-sm font-medium text-gray-300">문제별 세부 설정</label>
                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {questionConfigs.map((config, idx) => (
                      <div key={idx} className="bg-gray-800 p-3 rounded border border-gray-700">
                        <div className="text-xs font-medium text-gray-400 mb-2">문제 {idx + 1}</div>
                        
                        <div className="space-y-2">
                          <div>
                            <label className="text-xs text-gray-400 mb-1 block">난이도</label>
                            <div className="grid grid-cols-4 gap-1">
                              {(['Top', 'High', 'Mid', 'Low'] as Difficulty[]).map((lev) => (
                                <button
                                  key={lev}
                                  onClick={() => {
                                    const newConfigs = [...questionConfigs];
                                    newConfigs[idx].difficulty = lev;
                                    setQuestionConfigs(newConfigs);
                                  }}
                                  className={`py-1 text-xs rounded border transition-colors ${
                                    config.difficulty === lev 
                                      ? 'bg-indigo-600 border-indigo-500 text-white' 
                                      : 'bg-gray-700 border-gray-600 text-gray-400 hover:bg-gray-600'
                                  }`}
                                >
                                  {lev}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div>
                            <label className="text-xs text-gray-400 mb-1 block">문제 유형</label>
                            <select
                              value={config.questionType}
                              onChange={(e) => {
                                const newConfigs = [...questionConfigs];
                                newConfigs[idx].questionType = e.target.value as QuestionType;
                                setQuestionConfigs(newConfigs);
                              }}
                              className="w-full px-2 py-1 bg-gray-700 border border-gray-600 rounded text-white text-xs"
                            >
                              {(['사실적 이해', '추론적 이해', '비판적 이해', '적용/창의(보기)', '어휘/개념'] as QuestionType[]).map((type) => (
                                <option key={type} value={type}>{type}</option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="text-xs text-gray-400 mb-1 block">평가 요소</label>
                            <div className="flex flex-wrap gap-1">
                              {(['내용 일치', '전개 방식', '관점 비교', '사례 적용', '핵심 논지', '어휘 문맥'] as EvaluationCriteria[]).map((crit) => (
                                <button
                                  key={crit}
                                  onClick={() => {
                                    const newConfigs = [...questionConfigs];
                                    if (newConfigs[idx].evaluationCriteria.includes(crit)) {
                                      newConfigs[idx].evaluationCriteria = newConfigs[idx].evaluationCriteria.filter(c => c !== crit);
                                    } else {
                                      newConfigs[idx].evaluationCriteria = [...newConfigs[idx].evaluationCriteria, crit];
                                    }
                                    setQuestionConfigs(newConfigs);
                                  }}
                                  className={`px-1.5 py-0.5 text-xs rounded border transition-all ${
                                    config.evaluationCriteria.includes(crit)
                                      ? 'bg-teal-900/50 border-teal-500 text-teal-200'
                                      : 'bg-gray-700 border-gray-600 text-gray-500 hover:border-gray-500'
                                  }`}
                                >
                                  {crit}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </>
          ) : (
            <div className="space-y-4">
              <label className="text-sm font-semibold text-gray-300">분석할 텍스트 입력</label>
              
              <div className="flex gap-2 mb-2">
                <input 
                  type="file" 
                  accept=".pdf,.txt" 
                  onChange={(e) => handleFileUpload(e, 'ANALYSIS')}
                  className="hidden" 
                  id="analysis-file-upload"
                />
                <label 
                  htmlFor="analysis-file-upload" 
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-md cursor-pointer hover:bg-indigo-700 text-center transition-colors shadow-md"
                >
                  PDF/TXT 파일 업로드
                </label>
              </div>

              <textarea
                value={analysisText}
                onChange={(e) => setAnalysisText(e.target.value)}
                placeholder="또는 지문을 여기에 직접 붙여넣으세요..."
                className="w-full h-96 px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white text-sm leading-relaxed resize-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder-gray-500"
              />
              <button 
                onClick={() => setAnalysisText(SAMPLE_TEXT)}
                className="text-xs text-indigo-400 hover:text-indigo-300 underline"
              >
                예시 텍스트 불러오기
              </button>
            </div>
          )}
        </div>

        <div className="p-6 border-t border-gray-700 bg-gray-900">
          <Button 
            onClick={mode === 'GENERATION' ? handleGenerate : handleAnalyze}
            isLoading={loading}
            className="w-full shadow-lg h-12 text-lg"
          >
            {mode === 'GENERATION' ? '문항 세트 생성' : '구조 정밀 분석'}
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden relative bg-gray-100">
        
        {/* Header Actions */}
        {examData && (
          <div className="absolute top-4 right-8 flex gap-2 z-30 no-print">
            <button 
              onClick={() => setShowPreview(!showPreview)}
              className={`px-4 py-2 rounded-lg shadow-sm border text-sm font-medium flex items-center gap-2 transition-colors ${
                showPreview ? 'bg-indigo-100 text-indigo-700 border-indigo-300' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
              }`}
            >
              {showPreview ? '편집 모드로 돌아가기' : '시험지 미리보기 (평가원 양식)'}
            </button>
            <button 
              onClick={exportToJson}
              className="px-4 py-2 bg-white text-gray-700 rounded-lg shadow-sm border border-gray-200 text-sm font-medium hover:bg-gray-50 flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
              JSON
            </button>
            <button 
              onClick={downloadPdf}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg shadow-md text-sm font-medium hover:bg-indigo-700 flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
              PDF 다운로드
            </button>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 flex overflow-hidden relative">
          {!examData && !loading ? (
            <div className="flex-1 flex flex-col items-center justify-center text-gray-400 z-10">
              <svg className="w-20 h-20 mb-6 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path>
              </svg>
              <p className="text-xl font-medium text-gray-500">좌측 패널에서 설정을 완료하고 시작하세요</p>
              <p className="text-md mt-2 text-gray-400">Gemini AI가 수능/LEET 수준의 고난도 문항을 설계합니다</p>
            </div>
          ) : loading ? (
            <div className="flex-1 flex flex-col items-center justify-center z-10">
              <div className="relative">
                <div className="w-20 h-20 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
              </div>
              <p className="mt-8 text-lg text-indigo-800 font-medium animate-pulse whitespace-pre-wrap text-center">
                {loadingMessage}
              </p>
            </div>
          ) : examData ? (
            <div className="flex-1 w-full h-full z-10 overflow-auto bg-gray-100 flex justify-center">
              {showPreview ? (
                <div className="py-8 min-w-max">
                  <div className="shadow-2xl">
                    <ExamPaper data={examData} />
                  </div>
                </div>
              ) : (
                <div className="w-full h-full p-4 gap-4 flex">
                  {/* Split View Container */}
                  <div className="flex-1 flex bg-white shadow-2xl rounded-xl overflow-hidden ring-1 ring-black/5">
                    <div className="w-1/2 border-r border-gray-200 h-full p-8 bg-white overflow-hidden passage-viewer">
                      <PassageViewer 
                        title={examData.passage.title} 
                        paragraphs={examData.passage.content_paragraphs}
                        summary={examData.passage.summary}
                      />
                    </div>
                    <div className="w-1/2 h-full p-8 bg-gray-50 overflow-hidden question-viewer">
                      <QuestionViewer questions={examData.questions} />
                    </div>
                  </div>
                </div>
              )}
              
              {/* Hidden ExamPaper for PDF Generation */}
              <div className="fixed top-0 left-0 -z-50 opacity-0 pointer-events-none">
                 {/* Only render this when needed to avoid performance hit, but for simplicity keeping it here for ref */}
                 {/* We might need to clone it specifically for download if we want to ensure it renders freshly */}
              </div>
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}

export default App;
