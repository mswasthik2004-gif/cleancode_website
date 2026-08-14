import React from 'react';

const CleanCodeLogo = ({ size = 42, animated = true, style = {} }) => {
  return (
    <div
      className="cleancode-logo-container"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        position: 'relative',
        cursor: 'pointer',
        ...style
      }}
    >
      <svg
        viewBox="0 0 120 120"
        width="100%"
        height="100%"
        style={{ overflow: 'visible' }}
      >
        <defs>
          {/* Main Gradients */}
          <linearGradient id="hexGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6c63ff" />
            <stop offset="50%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#2dd4bf" />
          </linearGradient>

          <linearGradient id="leftBraceGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#a78bfa" />
            <stop offset="100%" stopColor="#6c63ff" />
          </linearGradient>

          <linearGradient id="rightBraceGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#2dd4bf" />
            <stop offset="100%" stopColor="#0284c7" />
          </linearGradient>

          <linearGradient id="cLoopGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#94a3b8" />
          </linearGradient>

          {/* Glow Filter */}
          <filter id="ccGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <style>
          {`
            @keyframes logoPulse {
              0% { transform: scale(1); filter: drop-shadow(0 0 2px rgba(108, 99, 255, 0.4)); }
              50% { transform: scale(1.03); filter: drop-shadow(0 0 12px rgba(56, 189, 248, 0.8)); }
              100% { transform: scale(1); filter: drop-shadow(0 0 2px rgba(108, 99, 255, 0.4)); }
            }
            @keyframes leftBraceShift {
              0% { transform: translateX(0); }
              50% { transform: translateX(-4px); }
              100% { transform: translateX(0); }
            }
            @keyframes rightBraceShift {
              0% { transform: translateX(0); }
              50% { transform: translateX(4px); }
              100% { transform: translateX(0); }
            }
            @keyframes shineEffect {
              0% { stroke-dashoffset: 240; }
              100% { stroke-dashoffset: 0; }
            }
            .cc-logo-hex {
              fill: var(--bg-3);
              stroke: url(#hexGrad);
              stroke-width: 4;
              stroke-linecap: round;
              stroke-linejoin: round;
              transition: all 0.3s ease;
              ${animated ? 'animation: logoPulse 4s infinite ease-in-out;' : ''}
            }
            .cleancode-logo-container:hover .cc-logo-hex {
              stroke-width: 6;
              fill: var(--bg-4);
              filter: drop-shadow(0 0 16px rgba(108, 99, 255, 0.9));
            }
            .cc-left-brace {
              stroke: url(#leftBraceGrad);
              stroke-width: 6;
              stroke-linecap: round;
              stroke-linejoin: round;
              fill: none;
              transition: all 0.3s ease;
              transform-origin: 60px 60px;
              ${animated ? 'animation: leftBraceShift 3s infinite ease-in-out;' : ''}
            }
            .cc-right-brace {
              stroke: url(#rightBraceGrad);
              stroke-width: 6;
              stroke-linecap: round;
              stroke-linejoin: round;
              fill: none;
              transition: all 0.3s ease;
              transform-origin: 60px 60px;
              ${animated ? 'animation: rightBraceShift 3s infinite ease-in-out;' : ''}
            }
            .cleancode-logo-container:hover .cc-left-brace {
              transform: translateX(-6px);
              stroke: #c084fc;
            }
            .cleancode-logo-container:hover .cc-right-brace {
              transform: translateX(6px);
              stroke: #2dd4bf;
            }
            .cc-loop-1 {
              stroke: url(#cLoopGrad);
              stroke-width: 5;
              fill: none;
              stroke-linecap: round;
              filter: url(#ccGlow);
            }
            .cc-loop-2 {
              stroke: url(#hexGrad);
              stroke-width: 3.5;
              fill: none;
              stroke-linecap: round;
              stroke-dasharray: 100;
              animation: shineEffect 3s infinite linear;
            }
          `}
        </style>

        {/* Outer Hexagon Shield */}
        <polygon
          className="cc-logo-hex"
          points="60,6 110,34 110,90 60,114 10,90 10,34"
        />

        {/* Outer Hexagon Shield Inner Border Line */}
        <polygon
          points="60,12 104,38 104,86 60,108 16,86 16,38"
          fill="none"
          stroke="rgba(255, 255, 255, 0.08)"
          strokeWidth="1.5"
        />

        {/* Left Coding Brace < */}
        <path
          className="cc-left-brace"
          d="M 36,40 L 22,60 L 36,80"
        />

        {/* Right Coding Brace > */}
        <path
          className="cc-right-brace"
          d="M 84,40 L 98,60 L 84,80"
        />

        {/* Central Interlocking Double C Loops */}
        {/* First 'C' Loop */}
        <path
          className="cc-loop-1"
          d="M 62,42 C 48,42 42,50 42,60 C 42,70 48,78 62,78 M 72,48 C 62,48 57,53 57,60 C 57,67 62,72 72,72"
        />

        {/* Moving glowing outline over the C loops */}
        <path
          className="cc-loop-2"
          d="M 62,42 C 48,42 42,50 42,60 C 42,70 48,78 62,78 M 72,48 C 62,48 57,53 57,60 C 57,67 62,72 72,72"
        />

        {/* Central Core Glow Point */}
        <circle cx="60" cy="60" r="3" fill="#ffffff" filter="url(#ccGlow)" />
      </svg>
    </div>
  );
};

export default CleanCodeLogo;
