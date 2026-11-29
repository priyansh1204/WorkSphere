'use client';

interface SidebarProps {
    activePage: string;
    onNavigate: (page: string) => void;
    role: string;
}

const menuItems = [
    { name: 'Dashboard', icon: '▦' },
    { name: 'Projects', icon: '▣' },
    { name: 'Tasks', icon: '✓' },
    { name: 'Employees', icon: '♙' },
    { name: 'Teams', icon: '♟' },
    { name: 'Analytics', icon: '▥' },
    { name: 'Notifications', icon: '♢' },
    { name: 'Audit Logs', icon: '◷' }
];

export default function Sidebar({
    activePage,
    onNavigate,
    role
}: SidebarProps) {

    const visibleItems = menuItems.filter(item => {
        if (item.name === 'Employees') {
            return ['owner', 'manager'].includes(role);
        }

        if (item.name === 'Audit Logs') {
            return ['owner', 'manager', 'auditor'].includes(role);
        }

        return true;
    });

    return (
        <aside className="sidebar">

            <div className="sidebar-brand">
                <h1>WorkSphere</h1>
                <span>Enterprise Workspace</span>
            </div>

            <div className="menu-label">WORKSPACE</div>

            <nav className="sidebar-menu">
                {visibleItems.map(item => (
                    <button
                        key={item.name}
                        type="button"
                        className={
                            activePage === item.name
                                ? 'nav-item active'
                                : 'nav-item'
                        }
                        onClick={() => onNavigate(item.name)}
                        aria-current={
                            activePage === item.name
                                ? 'page'
                                : undefined
                        }
                    >
                        <span className="nav-icon">
                            {item.icon}
                        </span>

                        <span>{item.name}</span>
                    </button>
                ))}
            </nav>

            <div className="sidebar-footer">
                <span>WorkSphere v1.0</span>
                <small>Project Management Platform</small>
            </div>

        </aside>
    );
}