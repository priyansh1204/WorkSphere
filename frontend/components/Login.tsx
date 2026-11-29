'use client';

import { useState, FormEvent } from 'react';
import { login } from '../lib/api';

interface LoginProps {
    onLogin: (tokens: {
        access: string;
        refresh: string;
    }) => void;
}

export default function Login({ onLogin }: LoginProps) {

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        setError('');
        setLoading(true);

        try {
            const tokens = await login(email, password);
            onLogin(tokens);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Unable to sign in'
            );
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="login-screen">

            <div className="login-brand">
                <h1>WorkSphere</h1>
                <h2>Manage work. Empower teams.</h2>

                <p>
                    A unified workspace for managing projects,
                    employees, tasks and business performance.
                </p>
            </div>

            <div className="login-panel">

                <form className="login-card" onSubmit={handleSubmit}>

                    <h2>Welcome back</h2>
                    <p>Sign in to your workspace</p>

                    {error && (
                        <div role="alert" className="error-message">
                            {error}
                        </div>
                    )}

                    <label htmlFor="email">Email address</label>

                    <input
                        id="email"
                        type="email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="Enter your email"
                        autoComplete="email"
                        required
                    />

                    <label htmlFor="password">Password</label>

                    <input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        required
                    />

                    <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowPassword(!showPassword)}
                    >
                        {showPassword ? 'Hide password' : 'Show password'}
                    </button>

                    <button
                        type="submit"
                        className="primary-button"
                        disabled={loading}
                    >
                        {loading ? 'Signing in...' : 'Sign in'}
                    </button>

                    <small>WorkSphere — Enterprise Workspace</small>

                </form>
            </div>
        </div>
    );
}