'use client';

import { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import styles from './page.module.css';
import { useVideoRecorder } from '../hooks/useVideoRecorder';
import { downloadVideo, downloadTranscriptPdf, downloadFeedbackPdf } from '../lib/download';

type Mode = 'recording' | 'transcript' | 'full';

const MODES: { value: Mode; label: string }[] = [
  { value: 'recording', label: '🎥 Recording Only' },
  { value: 'transcript', label: '📝 + Transcript' },
  { value: 'full', label: '⭐ + STAR Feedback' },
];

export default function Home() {
  const [question, setQuestion] = useState('');
  const [mode, setMode] = useState<Mode>('full');
  const [isLoading, setIsLoading] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [isDone, setIsDone] = useState(false);

  const liveVideoRef = useRef<HTMLVideoElement>(null);

  const {
    isRecording,
    mediaBlob,
    stream,
    startRecording,
    stopRecording,
    resetRecording,
  } = useVideoRecorder();

  // Attach live stream to video element when recording
  useEffect(() => {
    if (liveVideoRef.current && stream) {
      liveVideoRef.current.srcObject = stream;
    } else if (liveVideoRef.current && !stream) {
      liveVideoRef.current.srcObject = null;
    }
  }, [stream]);

  const handleStartPractice = () => {
    if (!question.trim()) {
      setError('Please enter a question first.');
      return;
    }
    setError('');
    startRecording();
  };

  const handleStopRecording = () => {
    stopRecording();
  };

  const handleAnalyze = async () => {
    if (!mediaBlob) {
      setError('No video/audio recorded.');
      return;
    }

    // Recording-only mode: skip LLM call entirely
    if (mode === 'recording') {
      setIsDone(true);
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('media', mediaBlob, 'response.webm');
      formData.append('question', question);
      // Map UI mode -> API mode ('transcript' or 'full')
      formData.append('mode', mode);

      const response = await fetch('/api/evaluate', {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Evaluation failed');
      }

      setTranscript(data.transcript ?? null);
      setFeedback(data.feedback ?? null);
      setIsDone(true);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'An error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = () => {
    setQuestion('');
    setTranscript(null);
    setFeedback(null);
    setError('');
    setIsDone(false);
    resetRecording();
  };

  const getAnalyzeLabel = () => {
    if (isLoading) return 'Analyzing...';
    if (mode === 'recording') return 'Save Recording';
    if (mode === 'transcript') return 'Get Transcript';
    return 'Get Feedback';
  };

  const getLoadingLabel = () => {
    if (mode === 'transcript') return 'Transcribing your response...';
    return 'Analyzing your response against the STAR framework...';
  };

  return (
    <main className={styles.main}>
      <div className={styles.header}>
        <h1 className={styles.title}>STAR Interview Trainer</h1>
        <p className={styles.subtitle}>
          Master your behavioral interviews with real-time AI feedback
        </p>
      </div>

      <div className={styles.container}>
        {!isDone ? (
          <>
            <div className={styles.inputGroup}>
              <label htmlFor="question" className={styles.label}>
                What behavioral question would you like to practice?
              </label>
              <textarea
                id="question"
                className={styles.textarea}
                placeholder="e.g., Tell me about a time you faced a significant challenge at work..."
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                disabled={isRecording || isLoading}
              />
            </div>

            <div className={styles.modeSelector}>
              <span className={styles.label}>What would you like after your session?</span>
              <div className={styles.modeToggleGroup} role="group" aria-label="Analysis mode">
                {MODES.map(({ value, label }) => (
                  <button
                    key={value}
                    id={`mode-${value}`}
                    className={`${styles.modeToggleButton} ${mode === value ? styles.modeToggleButtonActive : ''}`}
                    onClick={() => setMode(value)}
                    disabled={isRecording || isLoading}
                    aria-pressed={mode === value}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {error && <div style={{ color: 'var(--error)' }}>{error}</div>}

            {isRecording && (
              <div className={styles.videoContainer}>
                <video
                  ref={liveVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={styles.video}
                />
              </div>
            )}

            {!isRecording && mediaBlob && (
              <div className={styles.videoContainer}>
                <video
                  src={URL.createObjectURL(mediaBlob)}
                  controls
                  className={styles.video}
                />
              </div>
            )}

            <div className={styles.buttonGroup}>
              {!isRecording && !mediaBlob && (
                <button
                  className={`${styles.button} ${styles.primaryButton}`}
                  onClick={handleStartPractice}
                  disabled={isLoading}
                >
                  Start Practice
                </button>
              )}

              {isRecording && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', width: '100%', alignItems: 'center' }}>
                  <div className={styles.recordingIndicator}>
                    <div className={styles.dot}></div>
                    Recording your answer...
                  </div>
                  <button
                    className={`${styles.button} ${styles.stopButton}`}
                    onClick={handleStopRecording}
                  >
                    Stop Recording
                  </button>
                </div>
              )}

              {mediaBlob && !isRecording && (
                <>
                  <button
                    className={`${styles.button} ${styles.primaryButton}`}
                    onClick={handleAnalyze}
                    disabled={isLoading}
                  >
                    {getAnalyzeLabel()}
                  </button>
                  <button
                    className={`${styles.button} ${styles.secondaryButton}`}
                    onClick={resetRecording}
                    disabled={isLoading}
                  >
                    Retake
                  </button>
                </>
              )}

              {question && !isRecording && !mediaBlob && !isLoading && (
                <button
                  className={`${styles.button} ${styles.secondaryButton}`}
                  onClick={handleReset}
                >
                  Clear
                </button>
              )}
            </div>

            {isLoading && (
              <div className={styles.loading}>
                <div className={styles.spinner}></div>
                <p>{getLoadingLabel()}</p>
              </div>
            )}
          </>
        ) : (
          <div className={styles.resultsArea}>
            {mediaBlob && (
              <div className={styles.resultCard}>
                <div className={styles.resultCardHeader}>
                  <h2 className={styles.resultTitle}>Your Recording</h2>
                  <button
                    className={styles.downloadButton}
                    onClick={() => downloadVideo(mediaBlob)}
                    aria-label="Download recording"
                  >
                    ⬇ Download Video
                  </button>
                </div>
                <div className={styles.videoContainer}>
                  <video
                    src={URL.createObjectURL(mediaBlob)}
                    controls
                    className={styles.video}
                  />
                </div>
              </div>
            )}

            {transcript && (
              <div className={styles.resultCard}>
                <div className={styles.resultCardHeader}>
                  <h2 className={styles.resultTitle}>Your Transcript</h2>
                  <button
                    className={styles.downloadButton}
                    onClick={() => downloadTranscriptPdf(question, transcript)}
                    aria-label="Download transcript as PDF"
                  >
                    ⬇ Download PDF
                  </button>
                </div>
                <div className={styles.resultContent}>{transcript}</div>
              </div>
            )}

            {feedback && (
              <div className={styles.resultCard}>
                <div className={styles.resultCardHeader}>
                  <h2 className={styles.resultTitle}>STAR Feedback</h2>
                  <button
                    className={styles.downloadButton}
                    onClick={() => downloadFeedbackPdf(question, feedback)}
                    aria-label="Download feedback as PDF"
                  >
                    ⬇ Download PDF
                  </button>
                </div>
                <div className={styles.resultContent}>
                  <div className={styles.markdown}>
                    <ReactMarkdown>{feedback}</ReactMarkdown>
                  </div>
                </div>
              </div>
            )}

            <div className={styles.buttonGroup} style={{ marginTop: '1rem' }}>
              <button
                className={`${styles.button} ${styles.primaryButton}`}
                onClick={handleReset}
              >
                Try Another Question
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
