"use client";

import React, { useEffect, useRef, useState, useCallback } from 'react';
import Hls from 'hls.js';

interface Channel {
  name: string;
  logo: string;
  url: string;
}

const M3U_URL = 'https://iptv-org.github.io/iptv/index.m3u';
const MAX_RENDER = 100;

export default function IPTVPlayer() {
  const [allChannels, setAllChannels] = useState<Channel[]>([]);
  const [displayedChannels, setDisplayedChannels] = useState<Channel[]>([]);
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  // Fetch dan parse M3U
  useEffect(() => {
    const fetchChannels = async () => {
      try {
        const response = await fetch(M3U_URL);
        if (!response.ok) throw new Error("Gagal mengambil data");
        const text = await response.text();

        const lines = text.split('\n');
        const channels: Channel[] = [];
        let currentChannel: Partial<Channel> = {};

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i].trim();
          if (line.startsWith('#EXTINF:')) {
            const parts = line.split(',');
            currentChannel.name = parts.pop()?.trim() || "Unknown Channel";
            const logoMatch = line.match(/tvg-logo="([^"]+)"/);
            currentChannel.logo = logoMatch ? logoMatch[1] : '';
          } else if (line.startsWith('http')) {
            currentChannel.url = line;
            if (currentChannel.url && currentChannel.name) {
              channels.push(currentChannel as Channel);
            }
            currentChannel = {};
          }
        }

        setAllChannels(channels);
        setDisplayedChannels(channels.slice(0, MAX_RENDER));

        const defaultChannel = channels.find(c => c.name.toLowerCase().includes("red bull")) || channels[0];
        if (defaultChannel) setActiveChannel(defaultChannel);

        setLoading(false);
      } catch (err) {
        console.error("Error fetching M3U:", err);
        setError(true);
        setLoading(false);
      }
    };

    fetchChannels();
  }, []);

  // Handle Video Player HLS
  useEffect(() => {
    const video = videoRef.current;
    if (!activeChannel || !video) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (Hls.isSupported()) {
      const hls = new Hls({ lowLatencyMode: true, backBufferLength: 90 });
      hlsRef.current = hls;

      hls.loadSource(activeChannel.url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        video.play().catch((e: unknown) => console.log("Autoplay dicegah", e));
      });

      hls.on(Hls.Events.ERROR, function (_event, data) {
        if (data.fatal) {
          switch (data.type) {
            case Hls.ErrorTypes.NETWORK_ERROR:
              hls.startLoad();
              break;
            case Hls.ErrorTypes.MEDIA_ERROR:
              hls.recoverMediaError();
              break;
            default:
              hls.destroy();
              hlsRef.current = null;
              break;
          }
        }
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      // Untuk perangkat Apple (Safari/iOS) yang punya native HLS support
      video.src = activeChannel.url;
      video.play().catch((e: unknown) => console.log("Autoplay dicegah", e));
    }

    // Cleanup saat unmount atau ganti channel
    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [activeChannel]);

  // Handle Search dengan Debounce sederhana
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (!searchQuery) {
        setDisplayedChannels(allChannels.slice(0, MAX_RENDER));
        return;
      }
      const filtered = allChannels.filter(ch =>
        ch.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
      setDisplayedChannels(filtered.slice(0, MAX_RENDER)); // Batasi render agar DOM tidak berat
    }, 300);

    return () => clearTimeout(timeout);
  }, [searchQuery, allChannels]);

  // Handle Fullscreen Video dengan Keyboard D-Pad/Enter
  const handleVideoKeyDown = useCallback((e: React.KeyboardEvent<HTMLVideoElement>) => {
    const video = videoRef.current;
    if (!video) return;

    if (e.key === 'Enter') {
      e.preventDefault();
      if (!document.fullscreenElement) {
        if (video.requestFullscreen) {
          video.requestFullscreen();
        } else if ((video as any).webkitRequestFullscreen) {
          (video as any).webkitRequestFullscreen();
        }
      } else {
        if (document.exitFullscreen) {
          document.exitFullscreen();
        } else if ((document as any).webkitExitFullscreen) {
          (document as any).webkitExitFullscreen();
        }
      }
    }
  }, []);

  const handleChannelSelect = (ch: Channel) => {
    setActiveChannel(ch);
    if (typeof window !== 'undefined') {
      if (window.innerWidth < 768) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        videoRef.current?.focus();
      }
    }
  };

  return (
    <div className="bg-gray-900 text-white h-screen flex flex-col md:flex-row overflow-hidden font-sans">

      {/* --- BAGIAN VIDEO PLAYER --- */}
      <main className="w-full flex-none aspect-video md:aspect-auto md:flex-1 bg-black relative flex flex-col z-10 shadow-xl">
        <div className="absolute top-0 left-0 w-full p-3 md:p-6 bg-gradient-to-b from-black/90 via-black/40 to-transparent z-10 pointer-events-none transition-all">
          <h2 className="text-sm md:text-2xl font-bold drop-shadow-lg truncate tracking-wide text-gray-100">
            {activeChannel ? activeChannel.name : "Pilih Channel..."}
          </h2>
          <p className="text-xs text-gray-400 hidden md:block mt-1">Tekan "Enter" pada video untuk Layar Penuh</p>
        </div>

        <div className="flex-1 flex items-center justify-center bg-black w-full h-full p-2 md:p-0">
          <video
            ref={videoRef}
            controls
            tabIndex={0}
            onKeyDown={handleVideoKeyDown}
            className="w-full h-full object-contain outline-none focus:outline-none focus:ring-4 focus:ring-blue-500 focus:bg-gray-800 transition-all rounded-lg md:rounded-none"
          ></video>
        </div>
      </main>

      {/* --- BAGIAN SIDEBAR --- */}
      <aside className="w-full flex-1 md:w-96 bg-gray-900 flex flex-col border-t md:border-t-0 md:border-l border-gray-800 overflow-hidden relative z-0">
        <div className="p-4 md:p-5 border-b border-gray-800 bg-gray-900/95 backdrop-blur z-10 shrink-0">
          <div className="flex items-center gap-2 mb-4">
            <svg className="w-6 h-6 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path>
            </svg>
            <h1 className="text-xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-400 tracking-tight">
              Global IPTV
            </h1>
          </div>

          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
              </svg>
            </div>
            <input
              type="text"
              tabIndex={0}
              placeholder="Cari 30.000+ channel..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-gray-800 text-gray-100 border border-gray-700 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/50 transition-all shadow-inner mb-2"
            />
          </div>
          <div className="text-xs text-gray-400 font-medium">
            {loading ? "Menunggu data..." : `Menampilkan ${displayedChannels.length} dari ${searchQuery ? displayedChannels.length : allChannels.length} channel`}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 md:p-3 pb-6 space-y-2 scroll-smooth custom-scrollbar">
          {loading && (
            <div className="flex flex-col items-center justify-center h-full text-center text-gray-500 space-y-4">
              <svg className="animate-spin h-10 w-10 text-blue-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4}></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <div className="text-sm">
                <p className="font-semibold text-gray-300">Mengunduh database...</p>
                <p className="text-xs mt-1">Proses ini memakan waktu beberapa detik</p>
              </div>
            </div>
          )}

          {error && (
            <div className="text-center mt-10 text-red-400 text-sm">
              Gagal memuat database global. Periksa koneksi internet Anda.
            </div>
          )}

          {!loading && !error && displayedChannels.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-gray-500 pt-10">
              <svg className="w-12 h-12 mb-3 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
              <p>Channel tidak ditemukan</p>
            </div>
          )}

          {!loading && displayedChannels.map((ch, idx) => {
            const isActive = activeChannel?.name === ch.name;
            const logoSrc = ch.logo || 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" stroke="%236b7280" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="15" rx="2" ry="2"></rect><polyline points="17 2 12 7 7 2"></polyline></svg>';

            return (
              <button
                key={`${ch.name}-${idx}`}
                tabIndex={0}
                onClick={() => handleChannelSelect(ch)}
                onFocus={(e) => e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                className={`w-full text-left p-3 rounded-xl transition-all duration-200 flex items-center gap-4 group focus:outline-none focus:ring-4 focus:ring-blue-500 focus:bg-gray-800 focus:scale-[1.02] focus:z-10 relative ${isActive
                    ? 'bg-blue-600/20 border border-blue-500/50 shadow-sm'
                    : 'hover:bg-gray-800 border border-transparent'
                  }`}
              >
                <div className="w-12 h-12 bg-gray-800/80 rounded-lg flex-shrink-0 flex items-center justify-center overflow-hidden border border-gray-700 shadow-inner group-hover:border-blue-400/50 transition-colors">
                  <img
                    src={logoSrc}
                    alt="Logo"
                    className="w-full h-full object-contain p-1"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className={`font-medium truncate text-sm md:text-base ${isActive ? 'text-blue-400' : 'text-gray-200'}`}>
                    {ch.name}
                  </h3>
                  <p className="text-xs text-gray-500 truncate mt-0.5">Ketuk/OK untuk memutar</p>
                </div>
                {isActive && <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse mr-2"></div>}
              </button>
            )
          })}

          {!loading && allChannels.length > MAX_RENDER && !searchQuery && (
            <div className="text-xs text-center text-gray-500 mt-6 mb-4 py-2 border-t border-gray-800">
              + {allChannels.length - MAX_RENDER} channel lainnya tersembunyi. Gunakan pencarian.
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}