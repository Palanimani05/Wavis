/**
 * Generates Class Summary (5 Key Points, 5 Quiz Questions) and exports clean PDF via jsPDF.
 */

import { jsPDF } from 'jspdf';

/**
 * Builds 5 high-value key points from all visuals covered in the session.
 */
export function generateFiveKeyPoints(history, mainTopic) {
  const points = [];
  const seen = new Set();

  for (const item of history) {
    if (points.length >= 5) break;
    const candidate = item.bullets?.[0] || item.extract?.split(/[.!?]/)[0];
    if (candidate && !seen.has(candidate)) {
      seen.add(candidate);
      points.push(`${item.mainTopic}${item.subTopic && item.subTopic !== 'Overview' ? ` (${item.subTopic})` : ''}: ${candidate}`);
    }
  }

  // Pull secondary bullets if fewer than 5 visuals
  for (const item of history) {
    if (points.length >= 5) break;
    for (const b of item.bullets || []) {
      if (points.length >= 5) break;
      if (b && !seen.has(b)) {
        seen.add(b);
        points.push(b);
      }
    }
  }

  const fallbackTopic = mainTopic || 'Today’s Lesson';
  const defaults = [
    `${fallbackTopic} was explored visually step by step for clear classroom understanding.`,
    `Visual diagrams, animations, and real-world photos help reinforce core concepts faster.`,
    `Breaking complex subjects into smaller sub-topics improves long-term retention.`,
    `Real-time Q&A and examples connect classroom theory to practical applications.`,
    `Review the visual timeline and quiz below to test mastery of ${fallbackTopic}.`,
  ];

  let idx = 0;
  while (points.length < 5 && idx < defaults.length) {
    points.push(defaults[idx++]);
  }

  return points.slice(0, 5);
}

/**
 * Generates 5 interactive multiple-choice quiz questions grounded in the covered topics.
 */
export function generateFiveQuizQuestions(history, mainTopic) {
  const items = history.length > 0 ? history : [{ mainTopic: mainTopic || 'General Science', subTopic: 'Core Concept', bullets: [] }];
  const questions = [];

  for (let i = 0; i < 5; i++) {
    const item = items[i % items.length];
    const topicLabel = item.subTopic && item.subTopic !== 'Overview'
      ? `${item.mainTopic} — ${item.subTopic}`
      : item.mainTopic;
    const fact = item.bullets?.[i % (item.bullets?.length || 1)] || `It is a key part of ${item.mainTopic}.`;
    const otherTopics = items
      .filter((x) => x.title !== item.title)
      .map((x) => x.subTopic && x.subTopic !== 'Overview' ? `${x.mainTopic}: ${x.subTopic}` : x.mainTopic);

    const distractors = [
      otherTopics[0] || 'Unrelated manual process',
      otherTopics[1] || 'Random background noise',
      'None of the concepts discussed today',
    ];

    if (i === 0) {
      questions.push({
        id: `q_${i + 1}`,
        question: `Which concept best matches this description: "${fact.slice(0, 120)}${fact.length > 120 ? '...' : ''}"?`,
        options: shuffleWithAnswer(topicLabel, distractors, i),
        answer: topicLabel,
        explanation: fact,
      });
    } else if (i === 1) {
      questions.push({
        id: `q_${i + 1}`,
        question: `During today's lesson on ${item.mainTopic}, which area did we visualize?`,
        options: shuffleWithAnswer(
          item.subTopic && item.subTopic !== 'Overview' ? item.subTopic : item.mainTopic,
          ['Ancient Calligraphy', 'Deep Sea Plumbing', 'Unrelated Trivia'],
          i
        ),
        answer: item.subTopic && item.subTopic !== 'Overview' ? item.subTopic : item.mainTopic,
        explanation: `We specifically visualized ${topicLabel} during the session.`,
      });
    } else if (i === 2) {
      questions.push({
        id: `q_${i + 1}`,
        question: `What visual format is most effective for understanding how ${item.mainTopic} works step by step?`,
        options: ['Animated Process & Step-by-Step Breakdown', 'Blank Screen', 'Unlabeled Raw Numbers Only', 'Skipping the Topic'],
        answer: 'Animated Process & Step-by-Step Breakdown',
        explanation: `Breaking ${item.mainTopic} into 4 steps or an animated process makes cause-and-effect clear.`,
      });
    } else if (i === 3) {
      questions.push({
        id: `q_${i + 1}`,
        question: `True or False: ${fact.slice(0, 130)}`,
        options: ['True', 'False — unrelated to this topic', 'Only applies in fiction', 'Cannot be determined'],
        answer: 'True',
        explanation: `This key fact was covered directly under ${topicLabel}.`,
      });
    } else {
      questions.push({
        id: `q_${i + 1}`,
        question: `Which main topic served as the core theme for "${item.title || topicLabel}"?`,
        options: shuffleWithAnswer(item.mainTopic, ['Classical Music Theory', 'Medieval Pottery', 'Arctic Navigation'], i),
        answer: item.mainTopic,
        explanation: `${item.title || topicLabel} is part of our session on ${item.mainTopic}.`,
      });
    }
  }

  return questions;
}

function shuffleWithAnswer(answer, distractors, seed) {
  const unique = [answer];
  for (const d of distractors) {
    if (d && !unique.includes(d)) unique.push(d);
  }
  while (unique.length < 4) {
    unique.push(`Option ${unique.length + 1}`);
  }
  const arr = unique.slice(0, 4);
  const swapIdx = (seed + 1) % 4;
  const temp = arr[0];
  arr[0] = arr[swapIdx];
  arr[swapIdx] = temp;
  return arr;
}

/**
 * Generates and downloads a clean, well-formatted PDF Class Summary using jsPDF.
 */
export function downloadClassSummaryPDF({ mainTopic, mode, history, keyPoints, quizQuestions }) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 52;

  const ensureSpace = (needed = 40) => {
    if (y + needed > 780) {
      doc.addPage();
      y = 50;
    }
  };

  // Header Banner
  doc.setFillColor(224, 242, 254);
  doc.roundedRect(margin, y - 24, maxWidth, 64, 10, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42);
  doc.text('Wavis AI — Class Summary', margin + 16, y + 4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(14, 165, 233);
  doc.text(
    `Clarity in Every Class  •  Mode: ${mode}  •  Topic: ${mainTopic || 'Classroom Session'}  •  ${new Date().toLocaleDateString()}`,
    margin + 16,
    y + 24
  );
  y += 64;

  // Section 1: Topics Visualized
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(`Visuals Covered (${history.length})`, margin, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  if (history.length === 0) {
    doc.text('No visuals recorded in this session.', margin, y);
    y += 18;
  } else {
    history.forEach((item, idx) => {
      ensureSpace(36);
      doc.setTextColor(14, 165, 233);
      doc.setFont('helvetica', 'bold');
      doc.text(`${idx + 1}. ${item.mainTopic} — ${item.subTopic}`, margin, y);
      y += 14;
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      const lineText = doc.splitTextToSize(item.bullets?.[0] || item.title || '', maxWidth - 12);
      doc.text(lineText, margin + 12, y);
      y += lineText.length * 13 + 6;
    });
  }

  y += 10;
  ensureSpace(60);

  // Section 2: 5 Key Points
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('5 Key Points', margin, y);
  y += 18;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  keyPoints.forEach((pt, idx) => {
    ensureSpace(34);
    const wrapped = doc.splitTextToSize(`${idx + 1}. ${pt}`, maxWidth);
    doc.setTextColor(30, 41, 59);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 13 + 6;
  });

  y += 12;
  ensureSpace(60);

  // Section 3: 5 Quiz Questions
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('5 Quiz Questions', margin, y);
  y += 18;

  quizQuestions.forEach((q, idx) => {
    ensureSpace(80);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    const qLines = doc.splitTextToSize(`Q${idx + 1}. ${q.question}`, maxWidth);
    doc.text(qLines, margin, y);
    y += qLines.length * 13 + 4;

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    q.options.forEach((opt, oi) => {
      const letter = String.fromCharCode(65 + oi);
      const optLines = doc.splitTextToSize(`   ${letter}) ${opt}`, maxWidth - 12);
      doc.text(optLines, margin, y);
      y += optLines.length * 12 + 2;
    });
    doc.setTextColor(14, 165, 233);
    doc.text(`   Answer: ${q.answer}`, margin, y + 2);
    y += 18;
  });

  const safeTopic = (mainTopic || 'Class_Summary').replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Wavis_AI_${safeTopic}_Summary.pdf`);
}
