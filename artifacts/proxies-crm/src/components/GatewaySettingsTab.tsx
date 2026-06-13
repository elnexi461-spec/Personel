import { useState, useRef, useEffect } from "react";
import { useLocalConfig } from "@/hooks/use-local-config";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Lock, Key, Eye, EyeOff, Upload, Save, Trash2, Shield } from "lucide-react";

export function GatewaySettingsTab() {
  const { config, isLoaded, saveConfig, clearConfig } = useLocalConfig();
  const { toast } = useToast();

  const [endpoint, setEndpoint] = useState("");
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [kbFilename, setKbFilename] = useState<string | null>(null);
  const [kbContent, setKbContent] = useState<string | null>(null);
  const [kbSize, setKbSize] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isLoaded) {
      setEndpoint(config.endpoint);
      setToken(config.token);
      setKbFilename(config.kbFilename);
      setKbContent(config.kbContent);
      setKbSize(config.kbSize);
    }
  }, [config, isLoaded]);

  const handleSave = () => {
    saveConfig({
      endpoint,
      token,
      kbFilename,
      kbContent,
      kbSize,
    });
    toast({
      title: "Settings Saved",
      description: "Configuration saved securely to local storage",
    });
  };

  const handleClear = () => {
    if (window.confirm("Are you sure you want to clear all local settings?")) {
      clearConfig();
      setEndpoint("");
      setToken("");
      setKbFilename(null);
      setKbContent(null);
      setKbSize(null);
      toast({
        title: "Settings Cleared",
        description: "Local configuration has been wiped.",
      });
    }
  };

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.name.endsWith(".md")) {
      handleFileRead(file);
    } else {
      toast({
        variant: "destructive",
        title: "Invalid file type",
        description: "Only markdown (.md) files are supported.",
      });
    }
  };

  const handleFileRead = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      setKbFilename(file.name);
      setKbSize(file.size);
      setKbContent(e.target?.result as string);
    };
    reader.readAsText(file);
  };

  if (!isLoaded) return <div className="p-8 text-center text-muted-foreground">Loading secure context...</div>;

  return (
    <div className="max-w-4xl mx-auto py-6">
      <div className="bg-card border border-border rounded-lg shadow-sm">
        <div className="px-6 py-5 border-b border-border flex items-center space-x-2">
          <Shield className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-medium text-foreground">Secure Configuration</h2>
        </div>
        
        <div className="p-6 space-y-8">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Authenticated API Gateway String</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input 
                  value={endpoint}
                  onChange={(e) => setEndpoint(e.target.value)}
                  className="pl-10 font-mono text-sm"
                  placeholder="https://gateway.proxies.sx/v2/api/..."
                  data-testid="input-endpoint"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Team Notification Bot Token</Label>
              <div className="relative">
                <Key className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input 
                  type={showToken ? "text" : "password"}
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="pl-10 pr-10 font-mono text-sm"
                  placeholder="Enter Telegram/Slack webhook token"
                  data-testid="input-token"
                />
                <button 
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowToken(!showToken)}
                  data-testid="button-toggle-token"
                >
                  {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Upload Skills Knowledge Base (skills.md)</Label>
            <div 
              className="border-2 border-dashed border-border rounded-lg p-8 flex flex-col items-center justify-center text-center hover:border-primary/50 transition-colors cursor-pointer bg-muted/30"
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleFileDrop}
              onClick={() => fileInputRef.current?.click()}
              data-testid="dropzone-kb"
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                accept=".md"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileRead(file);
                }}
              />
              <Upload className="h-8 w-8 text-muted-foreground mb-3" />
              <p className="text-sm font-medium">Click or drag skills.md here</p>
              <p className="text-xs text-muted-foreground mt-1">Accepts markdown formatting only</p>
            </div>

            {kbContent && (
              <div className="mt-4 border border-border rounded bg-[#0b0c10] overflow-hidden">
                <div className="bg-muted px-4 py-2 border-b border-border flex justify-between items-center text-xs">
                  <span className="font-mono text-primary">{kbFilename}</span>
                  <span className="text-muted-foreground">{(kbSize ? kbSize / 1024 : 0).toFixed(2)} KB</span>
                </div>
                <div className="p-4 max-h-[200px] overflow-y-auto">
                  <pre className="text-xs font-mono text-muted-foreground whitespace-pre-wrap" data-testid="pre-kb-content">
                    {kbContent}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 bg-muted/20 border-t border-border flex items-center justify-between">
          <div className="flex items-center text-xs text-muted-foreground">
            <div className={`w-2 h-2 rounded-full mr-2 ${config.lastSaved ? 'bg-green-500' : 'bg-gray-500'}`} />
            Last saved: {config.lastSaved ? new Date(config.lastSaved).toLocaleString() : 'Never'}
          </div>
          <div className="flex space-x-3">
            <Button variant="outline" onClick={handleClear} data-testid="button-clear">
              <Trash2 className="h-4 w-4 mr-2 text-destructive" />
              Clear All
            </Button>
            <Button onClick={handleSave} data-testid="button-save">
              <Save className="h-4 w-4 mr-2" />
              Save Configuration
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}