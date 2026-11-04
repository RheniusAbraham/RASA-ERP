import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Search, Settings } from "lucide-react";
import Sidebar from "@/components/Sidebar";
import Breadcrumb from "@/components/Breadcrumb";
import UserMenu from "@/components/UserMenu";
import NotificationBell from "@/components/NotificationBell";
import Calculator from "@/components/Calculator";
import FileViewer from "@/components/FileViewer";
import { DataProvider } from "@/lib/store";

const geist = Plus_Jakarta_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-geist-sans" });

export const metadata: Metadata = {
  title: "RASA Constructions",
  description: "RASA Constructions ERP",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* sets the saved (or the computer's) theme before the page paints, so it never flashes light */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}`,
          }}
        />
      </head>
      <body className={geist.variable}>
        <DataProvider>
        <div className="layout-container">
          <h1 className="brand">RASA</h1>

          {/* Header */}
          <header className="header">
            <Breadcrumb />
            <div className="header-right">
              <div className="search-bar">
                <Search size={18} color="var(--text-muted)" />
                <input type="text" placeholder="Search..." />
              </div>
              <NotificationBell />
              <Calculator />
              <div className="header-icon"><Settings size={18} /></div>
              <UserMenu />
            </div>
          </header>

          {/* Sidebar */}
          <Sidebar />

          {/* Main Content Area */}
          <main className="main-content">

            {/* Page Content */}
            {children}
          </main>
        </div>
        <FileViewer />
        </DataProvider>
      </body>
    </html>
  );
}
