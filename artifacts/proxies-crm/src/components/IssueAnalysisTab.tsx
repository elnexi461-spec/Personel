import { useState, useRef } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useIssueCompiler } from "@/hooks/use-issue-compiler";
import { useToast } from "@/hooks/use-toast";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Upload, Copy, Download, FileText, CheckCircle, AlertCircle } from "lucide-react";

const issueSchema = z.object({
  clientRef: z.string().min(1, "Client Reference is required"),
  sourceUrl: z.string().url("Must be a valid URL").min(1, "Source URL is required"),
  category: z.string().min(1, "Category is required"),
  severity: z.string().min(1, "Severity is required"),
  description: z.string().min(10, "Description needs more detail"),
  technicalNotes: z.string().optional(),
});

type IssueFormValues = z.infer<typeof issueSchema>;

export function IssueAnalysisTab() {
  const { report, compile, exportCsv } = useIssueCompiler();
  const { toast } = useToast();
  
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<IssueFormValues>({
    resolver: zodResolver(issueSchema),
    defaultValues: {
      clientRef: "",
      sourceUrl: "",
      category: "",
      severity: "",
      description: "",
      technicalNotes: "",
    }
  });

  const onSubmit = (data: IssueFormValues) => {
    compile({
      clientRef: data.clientRef,
      sourceUrl: data.sourceUrl,
      category: data.category,
      severity: data.severity,
      description: data.description,
      technicalNotes: data.technicalNotes || "",
      screenshotFilename: screenshot ? screenshot.name : null,
    });
  };

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      handleFileChange(file);
    }
  };

  const handleFileChange = (file: File) => {
    setScreenshot(file);
    const reader = new FileReader();
    reader.onload = (e) => setPreview(e.target?.result as string);
    reader.readAsDataURL(file);
  };

  const copyJson = () => {
    if (!report) return;
    navigator.clipboard.writeText(JSON.stringify(report, null, 2));
    toast({
      title: "JSON Copied",
      description: "Compiled report copied to clipboard.",
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-full min-h-[calc(100vh-8rem)]">
      <div className="flex flex-col gap-6 bg-card border border-border p-6 rounded-lg">
        <div>
          <h2 className="text-xl font-semibold mb-1">Issue Compiler</h2>
          <p className="text-sm text-muted-foreground">Manually log and structure client incident reports.</p>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 flex-grow flex flex-col">
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="clientRef"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Client Reference ID</FormLabel>
                    <FormControl>
                      <Input placeholder="ENT-4821" data-testid="input-client-ref" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="sourceUrl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Source Community URL</FormLabel>
                    <FormControl>
                      <Input placeholder="https://..." data-testid="input-source-url" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Issue Category</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-category">
                          <SelectValue placeholder="Select category" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Connection Error">Connection Error</SelectItem>
                        <SelectItem value="Latency / Routing Fault">Latency / Routing Fault</SelectItem>
                        <SelectItem value="Authentication Failure">Authentication Failure</SelectItem>
                        <SelectItem value="IP Blocklist Detection">IP Blocklist Detection</SelectItem>
                        <SelectItem value="DNS Resolution Error">DNS Resolution Error</SelectItem>
                        <SelectItem value="Bandwidth Throttling">Bandwidth Throttling</SelectItem>
                        <SelectItem value="Protocol Mismatch">Protocol Mismatch</SelectItem>
                        <SelectItem value="Other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="severity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Severity Level</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-severity">
                          <SelectValue placeholder="Select severity" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Critical">Critical</SelectItem>
                        <SelectItem value="High">High</SelectItem>
                        <SelectItem value="Medium">Medium</SelectItem>
                        <SelectItem value="Low">Low</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Issue Description</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="Summary of the reported problem..." 
                      className="min-h-[100px]" 
                      data-testid="textarea-description"
                      {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="technicalNotes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Technical Notes</FormLabel>
                  <FormControl>
                    <Textarea 
                      placeholder="Routing path, affected nodes..." 
                      className="min-h-[80px] font-mono text-sm" 
                      data-testid="textarea-tech-notes"
                      {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-2">
              <Label>Upload Issue Screenshot (optional)</Label>
              <div 
                className="border-2 border-dashed border-border rounded-lg p-6 flex flex-col items-center justify-center text-center hover:border-primary/50 transition-colors cursor-pointer"
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleFileDrop}
                onClick={() => fileInputRef.current?.click()}
                data-testid="dropzone-screenshot"
              >
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  className="hidden" 
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileChange(file);
                  }}
                />
                {preview ? (
                  <div className="flex flex-col items-center">
                    <img src={preview} alt="Preview" className="h-20 object-contain rounded border border-border mb-2" />
                    <span className="text-xs text-muted-foreground">{screenshot?.name}</span>
                  </div>
                ) : (
                  <>
                    <Upload className="h-8 w-8 text-muted-foreground mb-2" />
                    <span className="text-sm text-muted-foreground">Drag and drop or click to upload</span>
                  </>
                )}
              </div>
            </div>

            <div className="mt-auto pt-6">
              <Button type="submit" className="w-full" size="lg" data-testid="button-compile">
                <FileText className="mr-2 h-4 w-4" />
                Compile Report
              </Button>
            </div>
          </form>
        </Form>
      </div>

      <div className="bg-[#0b0c10] border border-border rounded-lg p-6 flex flex-col h-full overflow-hidden">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-medium text-foreground flex items-center">
            {report ? <CheckCircle className="h-4 w-4 text-green-500 mr-2" /> : <AlertCircle className="h-4 w-4 text-muted-foreground mr-2" />}
            Compiled Output
          </h2>
          {report && (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={exportCsv} data-testid="button-export-csv">
                <Download className="mr-2 h-4 w-4" />
                Export CSV
              </Button>
              <Button variant="outline" size="sm" onClick={copyJson} data-testid="button-copy-json">
                <Copy className="mr-2 h-4 w-4" />
                Copy JSON
              </Button>
            </div>
          )}
        </div>
        
        <div className="bg-black/50 border border-border/50 rounded flex-grow p-4 overflow-auto relative group">
          {report ? (
            <pre className="text-xs text-muted-foreground font-mono whitespace-pre-wrap break-all" data-testid="pre-compiled-json">
              {JSON.stringify(report, null, 2)}
            </pre>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground font-mono">
              // Waiting for compilation...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}