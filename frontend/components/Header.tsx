'use client';

interface HeaderProps {
    page: string;
    role: string;
    organization: string;
    onLogout: () => void;
    onRefresh: () => void;
}

export default function Header({
    page,
    role,
    organization,
    onLogout,
    onRefresh
}: HeaderProps) {

    return (
        <header className="workspace-header">

            <div className="header-title">
                <h2>{page}</h2>
                <p>{organization}</p>
            </div>

            <div className="header-actions">

                <button
                    className="secondary-button"
                    onClick={onRefresh}
                >
                    Refresh Session
                </button>

                <div className="user-profile">

                    <div className="user-avatar">
                        {role.charAt(0).toUpperCase()}
                    </div>

                    <div>
                        <strong>
                            {role.charAt(0).toUpperCase()
                                + role.slice(1)}
                        </strong>
                        <small>Workspace Account</small>
                    </div>

                </div>

                <button
                    className="logout-button"
                    onClick={onLogout}
                >
                    Logout
                </button>

            </div>

        </header>
    );
}