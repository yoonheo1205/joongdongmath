import * as pdfjsLib from 'pdfjs-dist';
import { createWorker } from 'tesseract.js';
import { ReferenceDocument } from '../types';

// Set the worker source to the CDN
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/build/pdf.worker.min.mjs`;

// PDF를 이미지로 렌더링하는 함수
const renderPdfPageToImage = async (page: any, scale: number = 2): Promise<string> => {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  
  if (!context) {
    throw new Error('Canvas context not available');
  }
  
  canvas.height = viewport.height;
  canvas.width = viewport.width;
  
  await page.render({
    canvasContext: context,
    viewport: viewport,
  }).promise;
  
  return canvas.toDataURL('image/png');
};

// OCR을 사용하여 텍스트 추출
const extractTextWithOCR = async (imageDataUrl: string): Promise<string> => {
  const worker = await createWorker('kor+eng', 1, {
    logger: (m) => {
      // OCR 진행 상황 로깅 (선택적)
      if (m.status === 'recognizing text') {
        console.log(`OCR 진행률: ${Math.round(m.progress * 100)}%`);
      }
    },
  });
  
  const { data: { text } } = await worker.recognize(imageDataUrl);
  await worker.terminate();
  
  return text;
};

// 먼저 텍스트 기반 추출을 시도하고, 실패하면 OCR 사용
export const extractTextFromPdf = async (file: File, useOCR: boolean = true): Promise<ReferenceDocument> => {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  
  let fullText = '';
  let paragraphCount = 0;
  let needsOCR = false;

  // 먼저 텍스트 기반 추출 시도
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items
      .map((item: any) => item.str)
      .join(' ');
    
    // 텍스트가 거의 없으면 OCR이 필요할 수 있음
    if (pageText.trim().length < 50) {
      needsOCR = true;
    }
    
    fullText += pageText + '\n\n';
  }

  // OCR이 필요하거나 명시적으로 요청된 경우
  if (useOCR && (needsOCR || fullText.trim().length < 100)) {
    console.log('OCR을 사용하여 텍스트 추출 중...');
    fullText = '';
    
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const imageDataUrl = await renderPdfPageToImage(page, 2);
      const ocrText = await extractTextWithOCR(imageDataUrl);
      fullText += ocrText + '\n\n';
    }
  }

  // Basic stats
  const cleanText = fullText.trim();
  const paragraphs = cleanText.split(/\n\s*\n/).filter(p => p.trim().length > 0);

  return {
    name: file.name,
    text: cleanText,
    charCount: cleanText.length,
    paragraphCount: paragraphs.length,
  };
};