import React from 'react';
import { Link } from 'react-router-dom';
import { Home, AlertTriangle } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="glass-card rounded-2xl p-8 sm:p-10 max-w-md w-full text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-electric-500/15 border border-electric-500/30 text-electric-400">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="text-xs font-mono font-bold uppercase tracking-widest text-electric-400">
          404 Error
        </div>
        <h1 className="text-2xl font-extrabold text-white">Page not found</h1>
        <p className="text-sm text-slate-400">
          The page you are looking for does not exist or may have moved.
        </p>
        <div className="pt-2">
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-electric-500 hover:bg-electric-400 text-navy-950 font-bold text-sm px-5 py-2.5 transition"
          >
            <Home className="h-4 w-4" />
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
};
