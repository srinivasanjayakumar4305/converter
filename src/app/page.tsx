'use client';

import { useState, useEffect, useCallback } from 'react';

interface CloneJob {
  status: 'idle' | 'pending' | 'scraping' | 'converting' | 'complete' | 'error';
  progress: number;
  message: string;
  result?: any;
  error?: string;
}

export default function Home() {
  const [url, setUrl] = useState('');
  const [jobId, setJobId] = useState<string | null>(null);
  const [job, setJob] = useState<CloneJob>({
    status: 'idle',
    progress: 0,
    message: ''
  });
  const [activeTab, setActiveTab] = useState<'preview' | 'elementor' | 'structure'>('preview');

  // Poll job status
  useEffect(() => {
    if (!jobId || job.status === 'complete' || job.status === 'error') return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/clone?jobId=${jobId}`);
        const data = await res.json();
        setJob(data);
      } catch (error) {
        console.error('Failed to fetch job status:', error);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [jobId, job.status]);

  const handleClone = async () => {
    if (!url) return;

    // Validate URL
    try {
      new URL(url);
    } catch {
      setJob({
        status: 'error',
        progress: 0,
        message: 'Invalid URL',
        error: 'Please enter a valid URL (e.g., https://example.com)'
      });
      return;
    }

    // Reset state
    setJob({
      status: 'pending',
      progress: 0,
      message: 'Starting clone process...'
    });

    try {
      const res = await fetch('/api/clone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url })
      });

      const data = await res.json();

      if (data.success) {
        setJobId(data.jobId);
      } else {
        setJob({
          status: 'error',
          progress: 0,
          message: 'Failed to start clone',
          error: data.error
        });
      }
    } catch (error: any) {
      setJob({
        status: 'error',
        progress: 0,
        message: 'Request failed',
        error: error.message
      });
    }
  };

  const handleExport = async () => {
    if (!job.result?.elementorJson) return;

    const blob = new Blob([job.result.elementorJson], { type: 'application/json' });
    const downloadUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `elementor-${new Date().getTime()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(downloadUrl);
  };

  const handleCopyWPMeta = () => {
    if (!job.result?.wpMeta) return;
    navigator.clipboard.writeText(JSON.stringify(job.result.wpMeta, null, 2));
  };

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Header */}
      <header className="border-b border-zinc-800 bg-black/90 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            </div>
            <span className="text-xl font-bold bg-gradient-to-r from-white to-zinc-400 bg-clip-text text-transparent">
              CloneFlow
            </span>
          </div>
          <nav className="flex items-center gap-6">
            <a href="#" className="text-zinc-400 hover:text-white transition-colors">Features</a>
            <a href="#" className="text-zinc-400 hover:text-white transition-colors">Pricing</a>
            <a href="#" className="text-zinc-400 hover:text-white transition-colors">Docs</a>
            <button className="px-4 py-2 bg-white text-black rounded-full font-medium hover:bg-zinc-200 transition-colors">
              Sign In
            </button>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <section className="py-20 px-6 text-center relative overflow-hidden">
        {/* Gradient Background */}
        <div className="absolute inset-0 bg-gradient-to-b from-blue-500/10 via-purple-500/5 to-transparent pointer-events-none" />

        <div className="max-w-4xl mx-auto relative">
          <div className="inline-block px-4 py-1.5 bg-zinc-800/50 rounded-full text-sm text-zinc-400 mb-6 border border-zinc-700">
            ✨ Clone Any Website to WordPress/Elementor
          </div>

          <h1 className="text-5xl md:text-6xl font-bold mb-6 leading-tight">
            Clone websites to{' '}
            <span className="bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
              Elementor
            </span>{' '}
            in minutes
          </h1>

          <p className="text-xl text-zinc-400 mb-10 max-w-2xl mx-auto">
            Enter any URL, and we&apos;ll analyze the website structure, extract styles, and convert it into fully editable Elementor components.
          </p>

          {/* URL Input */}
          <div className="max-w-2xl mx-auto">
            <div className="flex gap-3 p-2 bg-zinc-900 rounded-2xl border border-zinc-800 shadow-2xl shadow-blue-500/10">
              <div className="flex-1 flex items-center gap-3 px-4">
                <svg className="w-5 h-5 text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                </svg>
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="Enter website URL (e.g., https://example.com)"
                  className="flex-1 bg-transparent text-white placeholder-zinc-500 outline-none py-3"
                  onKeyDown={(e) => e.key === 'Enter' && handleClone()}
                />
              </div>
              <button
                onClick={handleClone}
                disabled={job.status === 'scraping' || job.status === 'converting' || job.status === 'pending'}
                className="px-8 py-3 bg-gradient-to-r from-blue-500 to-purple-600 text-white font-semibold rounded-xl hover:from-blue-600 hover:to-purple-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {(job.status === 'scraping' || job.status === 'converting' || job.status === 'pending') ? (
                  <>
                    <svg className="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Cloning...
                  </>
                ) : (
                  <>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                    Clone Website
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Progress Bar */}
          {job.status !== 'idle' && job.status !== 'complete' && job.status !== 'error' && (
            <div className="max-w-2xl mx-auto mt-8">
              <div className="bg-zinc-800 rounded-full h-2 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-purple-600 transition-all duration-300"
                  style={{ width: `${job.progress}%` }}
                />
              </div>
              <p className="text-sm text-zinc-400 mt-3">{job.message}</p>
            </div>
          )}

          {/* Error Message */}
          {job.status === 'error' && (
            <div className="max-w-2xl mx-auto mt-8 p-4 bg-red-500/10 border border-red-500/30 rounded-xl">
              <p className="text-red-400">{job.error || 'An error occurred'}</p>
            </div>
          )}
        </div>
      </section>

      {/* Results Section */}
      {job.status === 'complete' && job.result && (
        <section className="py-12 px-6">
          <div className="max-w-7xl mx-auto">
            {/* Action Buttons */}
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold">Clone Results</h2>
              <div className="flex gap-3">
                <button
                  onClick={handleCopyWPMeta}
                  className="px-4 py-2 bg-zinc-800 text-white rounded-lg hover:bg-zinc-700 transition-colors flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                  </svg>
                  Copy WP Meta
                </button>
                <button
                  onClick={handleExport}
                  className="px-4 py-2 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-lg hover:from-blue-600 hover:to-purple-700 transition-all flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  Download Elementor JSON
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex gap-1 mb-6 bg-zinc-900 p-1 rounded-lg inline-flex">
              <button
                onClick={() => setActiveTab('preview')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${activeTab === 'preview'
                    ? 'bg-zinc-700 text-white'
                    : 'text-zinc-400 hover:text-white'
                  }`}
              >
                Preview
              </button>
              <button
                onClick={() => setActiveTab('structure')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${activeTab === 'structure'
                    ? 'bg-zinc-700 text-white'
                    : 'text-zinc-400 hover:text-white'
                  }`}
              >
                Structure
              </button>
              <button
                onClick={() => setActiveTab('elementor')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${activeTab === 'elementor'
                    ? 'bg-zinc-700 text-white'
                    : 'text-zinc-400 hover:text-white'
                  }`}
              >
                Elementor JSON
              </button>
            </div>

            {/* Tab Content */}
            <div className="bg-zinc-900 rounded-xl border border-zinc-800 overflow-hidden">
              {activeTab === 'preview' && (
                <div className="p-6">
                  <div className="flex items-center gap-3 mb-4 text-zinc-400">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                    </svg>
                    <span>Cloned from: <strong className="text-white">{job.result.scrapedPage.url}</strong></span>
                  </div>
                  <div className="bg-black rounded-lg p-4">
                    <p className="text-zinc-400 mb-2">Page Title: <span className="text-white">{job.result.scrapedPage.title}</span></p>
                    <p className="text-zinc-400 mb-2">Elements Detected: <span className="text-green-400">{countElements(job.result.scrapedPage.elements)}</span></p>
                    <p className="text-zinc-400 mb-2">Assets Found: <span className="text-blue-400">{job.result.scrapedPage.assets.length}</span></p>
                    <p className="text-zinc-400">Elementor Widgets: <span className="text-purple-400">{countWidgets(job.result.elementorData.content)}</span></p>
                  </div>
                </div>
              )}

              {activeTab === 'structure' && (
                <div className="p-6 max-h-[600px] overflow-auto">
                  <pre className="text-sm text-zinc-300 font-mono whitespace-pre-wrap">
                    {JSON.stringify(job.result.scrapedPage.elements, null, 2)}
                  </pre>
                </div>
              )}

              {activeTab === 'elementor' && (
                <div className="p-6 max-h-[600px] overflow-auto">
                  <pre className="text-sm text-zinc-300 font-mono whitespace-pre-wrap">
                    {job.result.elementorJson}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Features Section */}
      {job.status === 'idle' && (
        <section className="py-20 px-6">
          <div className="max-w-6xl mx-auto">
            <h2 className="text-3xl font-bold text-center mb-12">How It Works</h2>
            <div className="grid md:grid-cols-3 gap-8">
              <div className="p-6 bg-zinc-900 rounded-2xl border border-zinc-800">
                <div className="w-12 h-12 bg-blue-500/20 rounded-xl flex items-center justify-center mb-4">
                  <svg className="w-6 h-6 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold mb-2">1. Enter URL</h3>
                <p className="text-zinc-400">Paste any website URL you want to clone. We support most public websites.</p>
              </div>

              <div className="p-6 bg-zinc-900 rounded-2xl border border-zinc-800">
                <div className="w-12 h-12 bg-purple-500/20 rounded-xl flex items-center justify-center mb-4">
                  <svg className="w-6 h-6 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold mb-2">2. We Analyze</h3>
                <p className="text-zinc-400">Our engine scrapes the page, extracts structure, styles, images, and fonts.</p>
              </div>

              <div className="p-6 bg-zinc-900 rounded-2xl border border-zinc-800">
                <div className="w-12 h-12 bg-green-500/20 rounded-xl flex items-center justify-center mb-4">
                  <svg className="w-6 h-6 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold mb-2">3. Export to Elementor</h3>
                <p className="text-zinc-400">Download the Elementor JSON and import it into WordPress for full editing.</p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Footer */}
      <footer className="border-t border-zinc-800 py-12 px-6 mt-auto">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
              <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            </div>
            <span className="font-semibold">CloneFlow</span>
          </div>
          <p className="text-zinc-500 text-sm">
            © 2024 CloneFlow. Clone any website to WordPress/Elementor.
          </p>
          <div className="flex items-center gap-4">
            <a href="#" className="text-zinc-400 hover:text-white transition-colors">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M24 4.557c-.883.392-1.832.656-2.828.775 1.017-.609 1.798-1.574 2.165-2.724-.951.564-2.005.974-3.127 1.195-.897-.957-2.178-1.555-3.594-1.555-3.179 0-5.515 2.966-4.797 6.045-4.091-.205-7.719-2.165-10.148-5.144-1.29 2.213-.669 5.108 1.523 6.574-.806-.026-1.566-.247-2.229-.616-.054 2.281 1.581 4.415 3.949 4.89-.693.188-1.452.232-2.224.084.626 1.956 2.444 3.379 4.6 3.419-2.07 1.623-4.678 2.348-7.29 2.04 2.179 1.397 4.768 2.212 7.548 2.212 9.142 0 14.307-7.721 13.995-14.646.962-.695 1.797-1.562 2.457-2.549z" /></svg>
            </a>
            <a href="#" className="text-zinc-400 hover:text-white transition-colors">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" /></svg>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

// Helper functions
function countElements(elements: any[]): number {
  let count = 0;
  for (const el of elements) {
    count++;
    if (el.children) {
      count += countElements(el.children);
    }
  }
  return count;
}

function countWidgets(elements: any[]): number {
  let count = 0;
  for (const el of elements) {
    if (el.elType === 'widget') {
      count++;
    }
    if (el.elements) {
      count += countWidgets(el.elements);
    }
  }
  return count;
}
