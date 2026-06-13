import { useState, useEffect } from "react";
import { Clock, Shield, Server } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { IssueAnalysisTab } from "@/components/IssueAnalysisTab";
import { GatewaySettingsTab } from "@/components/GatewaySettingsTab";

export default function Dashboard() {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-background text-foreground">
      {/* Header Bar */}
      <header className="h-14 border-b border-border bg-card px-6 flex items-center justify-between sticky top-0 z-10 shrink-0">
        <div className="flex items-center space-x-4">
          <div className="flex items-center space-x-2 text-primary">
            <Server className="h-5 w-5" />
            <h1 className="font-bold tracking-tight text-lg">proxies.sx</h1>
          </div>
          <div className="w-px h-5 bg-border mx-2" />
          <span className="text-xs text-muted-foreground font-mono uppercase tracking-wider">
            Enterprise Proxy Infrastructure
          </span>
        </div>
        
        <div className="flex items-center space-x-6 text-xs font-mono">
          <div className="flex items-center space-x-2 bg-green-500/10 text-green-500 px-2.5 py-1 rounded border border-green-500/20">
            <Shield className="h-3.5 w-3.5" />
            <span>System: Secure</span>
          </div>
          <div className="flex items-center space-x-2 text-muted-foreground">
            <Clock className="h-3.5 w-3.5" />
            <span>{time.toISOString().replace('T', ' ').split('.')[0]} UTC</span>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 p-6 overflow-hidden flex flex-col">
        <Tabs defaultValue="analysis" className="flex-1 flex flex-col h-full">
          <TabsList className="bg-muted border-border inline-flex w-fit mb-6">
            <TabsTrigger value="analysis" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm px-6">
              Issue Analysis & Data Compiler
            </TabsTrigger>
            <TabsTrigger value="settings" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm px-6">
              Gateway Settings
            </TabsTrigger>
          </TabsList>
          
          <div className="flex-1 overflow-y-auto overflow-x-hidden min-h-0 relative">
            <TabsContent value="analysis" className="h-full m-0 data-[state=inactive]:hidden outline-none">
              <IssueAnalysisTab />
            </TabsContent>
            
            <TabsContent value="settings" className="h-full m-0 data-[state=inactive]:hidden outline-none">
              <GatewaySettingsTab />
            </TabsContent>
          </div>
        </Tabs>
      </main>
    </div>
  );
}