import React from 'react';

// Inverta Logo Component
export const InvertaLogo = ({ size = 'medium', showText = true, className = '' }) => {
  const sizes = {
    small: { width: 32, height: 32, fontSize: 'text-lg' },
    medium: { width: 48, height: 48, fontSize: 'text-2xl' },
    large: { width: 64, height: 64, fontSize: 'text-3xl' },
    xlarge: { width: 80, height: 80, fontSize: 'text-4xl' }
  };

  const { width, height, fontSize } = sizes[size] || sizes.medium;

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {/* Logo Icon */}
      <svg width={width} height={height} viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="invertaGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" style={{ stopColor: '#2563eb', stopOpacity: 1 }} />
            <stop offset="100%" style={{ stopColor: '#7c3aed', stopOpacity: 1 }} />
          </linearGradient>
        </defs>
        
        {/* Background circle */}
        <circle cx="100" cy="100" r="90" fill="url(#invertaGradient)" opacity="0.1"/>
        
        {/* Letter "I" formed by stacked boxes */}
        <g transform="translate(100, 100)">
          {/* Top box */}
          <rect x="-25" y="-70" width="50" height="35" fill="url(#invertaGradient)" rx="4"/>
          <rect x="-20" y="-67" width="40" height="29" fill="#ffffff" opacity="0.2" rx="2"/>
          
          {/* Middle box */}
          <rect x="-25" y="-25" width="50" height="35" fill="url(#invertaGradient)" rx="4"/>
          <rect x="-20" y="-22" width="40" height="29" fill="#ffffff" opacity="0.2" rx="2"/>
          
          {/* Bottom box */}
          <rect x="-25" y="20" width="50" height="35" fill="url(#invertaGradient)" rx="4"/>
          <rect x="-20" y="23" width="40" height="29" fill="#ffffff" opacity="0.2" rx="2"/>
          
          {/* Arrow showing transformation */}
          <path d="M 35 -50 L 50 -50 L 42 -40 Z" fill="#7c3aed"/>
          <path d="M 35 0 L 50 0 L 42 10 Z" fill="#7c3aed"/>
          <path d="M 35 40 L 50 40 L 42 50 Z" fill="#7c3aed"/>
        </g>
      </svg>

      {/* Text */}
      {showText && (
        <div className="flex flex-col">
          <span className={`font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent ${fontSize}`}>
            Inverta
          </span>
          <span className="text-xs text-gray-600 -mt-1">
            Smart Business Accounting
          </span>
        </div>
      )}
    </div>
  );
};

// Simple icon-only version
export const InvertaIcon = ({ size = 40, className = '' }) => {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" className={className}>
      <defs>
        <linearGradient id="invertaGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style={{ stopColor: '#2563eb', stopOpacity: 1 }} />
          <stop offset="100%" style={{ stopColor: '#7c3aed', stopOpacity: 1 }} />
        </linearGradient>
      </defs>
      
      <circle cx="100" cy="100" r="90" fill="url(#invertaGradient)" opacity="0.1"/>
      
      <g transform="translate(100, 100)">
        <rect x="-25" y="-70" width="50" height="35" fill="url(#invertaGradient)" rx="4"/>
        <rect x="-20" y="-67" width="40" height="29" fill="#ffffff" opacity="0.2" rx="2"/>
        
        <rect x="-25" y="-25" width="50" height="35" fill="url(#invertaGradient)" rx="4"/>
        <rect x="-20" y="-22" width="40" height="29" fill="#ffffff" opacity="0.2" rx="2"/>
        
        <rect x="-25" y="20" width="50" height="35" fill="url(#invertaGradient)" rx="4"/>
        <rect x="-20" y="23" width="40" height="29" fill="#ffffff" opacity="0.2" rx="2"/>
        
        <path d="M 35 -50 L 50 -50 L 42 -40 Z" fill="#7c3aed"/>
        <path d="M 35 0 L 50 0 L 42 10 Z" fill="#7c3aed"/>
        <path d="M 35 40 L 50 40 L 42 50 Z" fill="#7c3aed"/>
      </g>
    </svg>
  );
};

export default InvertaLogo;
