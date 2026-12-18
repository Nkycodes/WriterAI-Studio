import { Link } from 'react-router-dom';

interface BrandLogoProps {
  to?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function BrandLogo({ to = '/', size = 'md' }: BrandLogoProps) {
  const iconBox =
    size === 'sm' ? 'h-8 w-8 rounded-lg' : size === 'lg' ? 'h-11 w-11 rounded-xl' : 'h-9 w-9 rounded-xl';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';

  return (
    <Link to={to} className="inline-flex items-center gap-2.5 group focus:outline-none">
      <div
        className={`${iconBox} bg-gradient-to-br from-violet-500 via-indigo-500 to-fuchsia-500 p-[1.5px] shadow-lg shadow-violet-600/30 transition-transform duration-200 group-hover:scale-105`}
      >
        <div className="flex h-full w-full items-center justify-center rounded-[inherit] bg-navy-950/90">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-5 w-5 text-violet-300"
            aria-hidden="true"
          >
            <path
              d="M19.5 4.5C15.2 4.8 11.4 7.1 9.2 10.7L5.5 16.8L4.5 19.5L7.2 18.5L13.3 14.8C16.9 12.6 19.2 8.8 19.5 4.5Z"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M9.5 14.5L5.5 18.5"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
            <path
              d="M15.5 3.5L16.2 5.2L17.9 5.9L16.2 6.6L15.5 8.3L14.8 6.6L13.1 5.9L14.8 5.2L15.5 3.5Z"
              fill="#c4b5fd"
            />
          </svg>
        </div>
      </div>
      <div className="flex flex-col leading-none">
        <span className={`${textSize} font-bold tracking-tight text-white`}>
          Writer<span className="bg-gradient-to-r from-violet-400 to-fuchsia-300 bg-clip-text text-transparent">AI</span>{' '}
          <span className="font-medium text-slate-300">Studio</span>
        </span>
      </div>
    </Link>
  );
}
