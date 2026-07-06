import { usePath, Link } from "./router";
import { Header } from "./components/layout/Header";
import type { NavItem } from "./components/layout/NavTabs";
import DashboardPage from "./pages/DashboardPage";
import GeneratorPage from "./pages/GeneratorPage";
import OrderDirectivesPage from "./pages/OrderDirectivesPage";
import RegistriesPage from "./pages/RegistriesPage";
import RegistryPage from "./pages/RegistryPage";
import TemplatesPage from "./pages/TemplatesPage";
import ContactsPage from "./pages/ContactsPage";

function NotFoundPage() {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <h2 className="text-xl font-semibold text-ink-900">Страница не найдена</h2>
      <p className="text-sm text-ink-500">Такого адреса нет в приложении.</p>
      <Link to="/" className="text-sm font-medium text-brand-600 hover:underline">
        На главную →
      </Link>
    </div>
  );
}

const DashboardIcon = (
  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
    <path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" />
  </svg>
);
const GeneratorIcon = (
  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M4 4a2 2 0 012-2h6.586A2 2 0 0114 2.586L16.414 5A2 2 0 0117 6.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm6 1a1 1 0 10-2 0v5.586L6.707 9.293a1 1 0 10-1.414 1.414l3 3a1 1 0 001.414 0l3-3a1 1 0 10-1.414-1.414L10 10.586V5z" clipRule="evenodd" />
  </svg>
);
const RegistriesIcon = (
  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
    <path d="M9 4.804A7.968 7.968 0 005.5 4c-1.255 0-2.443.29-3.5.804v10A7.969 7.969 0 015.5 14c1.669 0 3.218.51 4.5 1.385A7.962 7.962 0 0114.5 14c1.255 0 2.443.29 3.5.804v-10A7.968 7.968 0 0014.5 4c-1.255 0-2.443.29-3.5.804V12a1 1 0 11-2 0V4.804z" />
  </svg>
);
const OrdersIcon = (
  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M3 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 4a1 1 0 011-1h6a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" />
  </svg>
);
const TemplatesIcon = (
  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
    <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd" />
  </svg>
);
const ContactsIcon = (
  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
    <path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM17 6a3 3 0 11-6 0 3 3 0 016 0zM12.93 17c.046-.327.07-.66.07-1a6.97 6.97 0 00-1.5-4.33A5 5 0 0119 16v1h-6.07zM6 11a5 5 0 015 5v1H1v-1a5 5 0 015-5z" />
  </svg>
);

export default function App() {
  const path = usePath();

  const isOrders = path.startsWith("/order-directives");
  const isRegistries = path.startsWith("/registries");
  const isGenerator = path.startsWith("/generator");
  const isTemplates = path.startsWith("/templates");
  const isContacts = path.startsWith("/contacts");
  const isDashboard = path === "/";
  const isKnownRoute = isOrders || isRegistries || isGenerator || isTemplates || isContacts || isDashboard;

  // Extract registry id from /registries/:id
  const registryMatch = path.match(/^\/registries\/([^/]+)/);
  const registryId = registryMatch ? registryMatch[1] : null;

  const navItems: NavItem[] = [
    { to: "/", label: "Обзор", icon: DashboardIcon, active: isDashboard },
    { to: "/generator", label: "Генератор ИД", icon: GeneratorIcon, active: isGenerator },
    { to: "/registries", label: "Реестры актов", icon: RegistriesIcon, active: isRegistries },
    { to: "/order-directives", label: "Приказы и распоряжения", icon: OrdersIcon, active: isOrders },
    { to: "/contacts", label: "Организации и лица", icon: ContactsIcon, active: isContacts },
    { to: "/templates", label: "Шаблоны", icon: TemplatesIcon, active: isTemplates },
  ];

  return (
    <div className="min-h-screen bg-ink-50">
      <Header items={navItems} />

      <main className="mx-auto max-w-6xl px-4 py-8">
        {isOrders && <OrderDirectivesPage />}
        {isRegistries && registryId && <RegistryPage registryId={registryId} />}
        {isRegistries && !registryId && <RegistriesPage />}
        {isGenerator && <GeneratorPage />}
        {isTemplates && <TemplatesPage />}
        {isContacts && <ContactsPage />}
        {isDashboard && <DashboardPage />}
        {!isKnownRoute && <NotFoundPage />}
      </main>
    </div>
  );
}
