"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog"
import { Loader2, Terminal, BookOpenText, AlertCircle, ChevronsUpDown, Truck } from "lucide-react"
import ReactMarkdown from 'react-markdown'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'


interface PLModel {
  objective_function: { type: string; expression: string }
  constraints: string[]
  non_negativity: string[]
  variables: string[]
}
interface ApiResponse { model: PLModel; explanation: string }
interface SimplexSolution { Z: number; variaveis: { [key: string]: number }; }

export default function Home() {
  
  const [exercise, setExercise] = useState("")
  const [result, setResult] = useState<ApiResponse | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showExplanation, setShowExplanation] = useState(false)
  const [isResultModalOpen, setIsResultModalOpen] = useState(false)
  const [simplexSolution, setSimplexSolution] = useState<SimplexSolution | null>(null)
  const [simplexError, setSimplexError] = useState<string | null>(null)
  const [isCalculatingSimplex, setIsCalculatingSimplex] = useState(false)
  const [simplexStepsLog, setSimplexStepsLog] = useState<string | null>(null)
  const [showSimplexSteps, setShowSimplexSteps] = useState(false)

  const handleSubmit = async () => {
    setIsLoading(true)
    setError(null)
    setResult(null)
    setShowExplanation(false)
    setIsResultModalOpen(false)
    setSimplexSolution(null)
    setSimplexError(null)
    setSimplexStepsLog(null)
    setShowSimplexSteps(false)

    try {
      const response = await fetch('/api/solve-lp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exercise }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        setError(errorData.error || `Erro HTTP: ${response.status}`)
        return // encerra em caso de erro da API
      }

      const data: ApiResponse = await response.json()
      setResult(data)
      setIsResultModalOpen(true)

    } catch (err) {
      console.error("Fetch API error:", err) // erro de rede/fetch
      setError("Falha ao conectar com o servidor.")
    } finally {
      // Sempre garante que o loading termine se o modal não foi aberto
      // (se modal abriu, ele cobre o botão. Se de erro antes, já parou)
      if (!isResultModalOpen) {
        setIsLoading(false)
      }
    }
  }

 
  const handleModalChange = (open: boolean) => {
    setIsResultModalOpen(open)
    if (!open) {
      setIsLoading(false) 
      setSimplexSolution(null)
      setSimplexError(null)
      setSimplexStepsLog(null)
      setShowSimplexSteps(false)
    }
  }

  const canRunStandardSimplex = (model: PLModel | null): boolean => {
    if (!model) return false;
    const isMaximize = model.objective_function.type === "Maximize";
    const allConstraintsLTE = model.constraints.every(c => c.includes("<="));
    return isMaximize && allConstraintsLTE;
  };

  const handleRunSimplex = async () => { 
      if (!result?.model) return;
      setIsCalculatingSimplex(true);
      setSimplexError(null);
      setSimplexSolution(null);
      setSimplexStepsLog(null);
      setShowSimplexSteps(false);
      
      try {
         const response = await fetch('/api/solve-simplex', {
             method: 'POST',
             headers: { 'Content-Type': 'application/json' },
             body: JSON.stringify(result.model), 
         });

         const data = await response.json(); 

         if (!data || data.finalSolution === undefined || data.stepsLog === undefined) {
             throw new Error("Resposta da API Simplex não contém os dados esperados.");
         }
         
         setSimplexSolution(data.finalSolution);
         setSimplexStepsLog(data.stepsLog);
         if (data.error) {
             setSimplexError(data.error);
         }

      } catch (err) {
          // Captura erros de fetch, JSON parse, ou o erro lançado acima
          console.error("Erro ao calcular/buscar solução Simplex:", err);
          setSimplexError("Ocorreu um erro ao tentar calcular a solução Simplex."); // Mensagem mais genérica
          setSimplexSolution(null); 
          setSimplexStepsLog(null); 
      } finally {
          setIsCalculatingSimplex(false);
      }
  };

  const canRunGraphicalMethod = (model: PLModel | null): boolean => {
    if (!model) return false;
    return model.variables.length === 2;
  };

  const generateGraphPoints = (model: PLModel): { x: number; y: number; name: string }[] => {
    if (!model || model.variables.length !== 2) return [];
    
    const points: { x: number; y: number; name: string }[] = [];
    const xVar = model.variables[0];
    const yVar = model.variables[1];
    
    let maxX = 0;
    let maxY = 0;
    
    model.constraints.forEach(constraint => {
      const terms = constraint.match(/([+-]?\d*\.?\d*)\s*([a-zA-Z]\d*)/g) || [];
      const coeffs = terms.map(term => {
        const [coeff] = term.split(/[a-zA-Z]/);
        return coeff ? parseFloat(coeff) : 1;
      });
      
      const bMatch = constraint.match(/[<>=]\s*(\d+)/);
      const b = bMatch ? parseFloat(bMatch[1]) : 0;
      
      if (coeffs[0] !== 0) {
        maxX = Math.max(maxX, Math.abs(b / coeffs[0]));
      }
      if (coeffs[1] !== 0) {
        maxY = Math.max(maxY, Math.abs(b / coeffs[1]));
      }
    });
    
    maxX = maxX * 1.2;
    maxY = maxY * 1.2;
    
    
    model.constraints.forEach((constraint, index) => {
      const terms = constraint.match(/([+-]?\d*\.?\d*)\s*([a-zA-Z]\d*)/g) || [];
      const coeffs = terms.map(term => {
        const [coeff] = term.split(/[a-zA-Z]/);
        return coeff ? parseFloat(coeff) : 1;
      });
      
      const bMatch = constraint.match(/[<>=]\s*(\d+)/);
      const b = bMatch ? parseFloat(bMatch[1]) : 0;
      
      
      const numPoints = 100;
      for (let i = 0; i <= numPoints; i++) {
        const x = (maxX * i) / numPoints;
        if (coeffs[1] !== 0) {
          const y = (b - coeffs[0] * x) / coeffs[1];
          if (y >= 0 && y <= maxY) {
            points.push({
              x: Number(x.toFixed(2)),
              y: Number(y.toFixed(2)),
              name: `Restrição ${index + 1}`
            });
          }
        }
      }
    });

    
    model.constraints.forEach((constraint, index) => {
      const terms = constraint.match(/([+-]?\d*\.?\d*)\s*([a-zA-Z]\d*)/g) || [];
      const coeffs = terms.map(term => {
        const [coeff] = term.split(/[a-zA-Z]/);
        return coeff ? parseFloat(coeff) : 1;
      });
      
      const bMatch = constraint.match(/[<>=]\s*(\d+)/);
      const b = bMatch ? parseFloat(bMatch[1]) : 0;
      
      if (coeffs[0] !== 0) {
        const x = b / coeffs[0];
        if (x >= 0 && x <= maxX) {
          points.push({
            x: Number(x.toFixed(2)),
            y: 0,
            name: `Interseção ${index + 1} com ${xVar}`
          });
        }
      }
      if (coeffs[1] !== 0) {
        const y = b / coeffs[1];
        if (y >= 0 && y <= maxY) {
          points.push({
            x: 0,
            y: Number(y.toFixed(2)),
            name: `Interseção ${index + 1} com ${yVar}`
          });
        }
      }
    });

    
    const objTerms = model.objective_function.expression.match(/([+-]?\d*\.?\d*)\s*([a-zA-Z]\d*)/g) || [];
    const objCoeffs = objTerms.map(term => {
      const [coeff] = term.split(/[a-zA-Z]/);
      return coeff ? parseFloat(coeff) : 1;
    });

    if (objCoeffs.length >= 2) {
      const numPoints = 100;
      for (let i = 0; i <= numPoints; i++) {
        const x = (maxX * i) / numPoints;
        if (objCoeffs[1] !== 0) {
          const y = (objCoeffs[0] * x) / objCoeffs[1];
          if (y >= 0 && y <= maxY) {
            points.push({
              x: Number(x.toFixed(2)),
              y: Number(y.toFixed(2)),
              name: 'Função Objetivo'
            });
          }
        }
      }
    }
    
    return points;
  };

  return (
    <main className="$1" style={{ fontFamily: 'Roboto, Arial, Helvetica, sans-serif' }}>
      <div className="w-full max-w-2xl mx-auto space-y-6">
        <Card className="shadow-2xl border border-neutral-800 overflow-hidden bg-neutral-900/60 backdrop-blur-sm">
           <div className="bg-sky-400 h-2 w-full" />
          <CardHeader className="pt-8 pb-6 px-8">
            <CardTitle className="text-center text-2xl md:text-3xl font-bold text-neutral-100">
              LinearSolution: Solução Inteligente de Programação Linear
              <h2 className="text-lg font-medium text-neutral-300 mb-1">Soluciona Programação Linear Utilizando IA Treinada</h2>
            </CardTitle>
            <div className="h-1 w-20 bg-sky-400/60 mx-auto mt-4 rounded-full" />
          </CardHeader>
          <CardContent className="px-8">
            <div className="grid gap-6 md:grid-cols-3 items-start">
              <div className="md:col-span-2 order-2 md:order-1">
                <Textarea
                  id="exercise"
                  value={exercise}
                  onChange={(e) => setExercise(e.target.value)}
                  placeholder="Digite seu exercício aqui..."
                  className="min-h-[220px] resize-none border-neutral-800 bg-neutral-950/60 text-neutral-100 placeholder:text-neutral-400 focus-visible:ring-sky-400 text-base"
                  disabled={isLoading}
                />
              </div>
              <div className="md:col-span-1 order-1 md:order-2">
                <div className="rounded-lg border border-neutral-800 bg-neutral-900/60 p-4">
                  <p className="text-sm text-neutral-400">
                    A IA pode cometer erros. Considere verificar informações importantes.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-center pt-4 pb-8 px-8">
            <div className="flex flex-col gap-4 items-center">
              <Button
                onClick={handleSubmit}
                disabled={isLoading || !exercise.trim()}
                className="bg-sky-400 hover:bg-sky-300 text-white px-8 py-2 h-auto text-base font-medium rounded-md transition-all hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isLoading && <Loader2 className="h-4 w-4 animate-spin" />} 
                {isLoading ? "Analisando..." : "Enviar"}
              </Button>
              <Button
                onClick={() => window.location.href = '/transporte'}
                className="bg-sky-400 hover:bg-sky-300 text-white px-8 py-2 h-auto text-base font-medium rounded-md transition-all hover:shadow-md flex items-center gap-2"
              >
                <Truck className="h-4 w-4" />
                É um Método de Transporte?
              </Button>
            </div>
          </CardFooter>
        </Card>

        {error && (
          <Alert variant="destructive" className="shadow-md">
            <Terminal className="h-4 w-4" />
            <AlertTitle>Erro!</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Dialog open={isResultModalOpen} onOpenChange={handleModalChange}>
          <DialogContent className="sm:max-w-3xl lg:max-w-4xl max-h-[90vh] flex flex-col p-0 border border-neutral-800 rounded-lg shadow-2xl bg-neutral-900/95">
            {result && (
              <>
                <DialogHeader className="px-6 pt-6 pb-4 bg-gradient-to-r from-neutral-900 to-neutral-950 border-b border-neutral-800 flex-shrink-0 rounded-t-lg">
                  <DialogTitle className="text-xl font-bold text-neutral-100">
                    Modelo de PL Identificado
                  </DialogTitle>
                  <DialogDescription className="text-neutral-400">
                    Resultado da análise do exercício fornecido.
                  </DialogDescription>
                </DialogHeader>

                <div className="flex-grow overflow-y-auto p-6 space-y-4 bg-neutral-950">
                  <div className="space-y-2">
                    <h3 className="text-base font-semibold text-neutral-300">Modelo de Programação Linear:</h3>
                    <div className="pl-4">
                        <p className="text-sm text-neutral-100">
                           <span className="font-medium">FO ({result.model.objective_function.type}):</span> 
                           <code className="ml-1 font-mono bg-neutral-800 px-1.5 py-0.5 rounded text-neutral-100">{result.model.objective_function.expression}</code>
                        </p>
                    </div>
                    <div className="pl-4 pt-1">
                        <p className="text-sm font-medium text-neutral-100 mb-1">Variáveis:</p>
                        <ul className="list-disc list-outside pl-5 space-y-1">
                        {result.model.variables.map((variable, index) => (
                            <li key={`variable-${index}`} className="text-sm">
                                <code className="font-mono bg-neutral-800 px-1.5 py-0.5 rounded text-neutral-100">{variable}</code>
                            </li>
                        ))}
                        </ul>
                    </div>
                    <div className="pl-4 pt-1">
                        <p className="text-sm font-medium text-neutral-100 mb-1">Restrições:</p>
                        <ul className="list-disc list-outside pl-5 space-y-1">
                        {result.model.constraints.map((constraint, index) => (
                            <li key={`constraint-${index}`} className="text-sm">
                                <code className="font-mono bg-neutral-800 px-1.5 py-0.5 rounded text-neutral-100">{constraint}</code>
                            </li>
                        ))}
                        </ul>
                    </div>
                     <div className="pl-4 pt-1">
                        <p className="text-sm font-medium text-neutral-100 mb-1">Não Negatividade:</p>
                        <ul className="list-disc list-outside pl-5 space-y-1">
                        {result.model.non_negativity.map((nn, index) => (
                            <li key={`nn-${index}`} className="text-sm">
                                <code className="font-mono bg-neutral-800 px-1.5 py-0.5 rounded text-neutral-100">{nn}</code>
                            </li>
                        ))}
                        </ul>
                    </div>
                  </div>
                  
                  {canRunGraphicalMethod(result.model) && (
                    <div className="pt-4 border-t border-neutral-800 mt-4 space-y-3">
                      <h3 className="text-base font-semibold text-neutral-300">Visualização Gráfica:</h3>
                      <div className="w-full h-[400px] bg-neutral-950 rounded-lg border border-neutral-800 p-4">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart
                            data={generateGraphPoints(result.model)}
                            margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                          >
                            <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
                            <XAxis 
                              dataKey="x" 
                              label={{ value: result.model.variables[0], position: 'insideBottomRight', offset: -5 }} 
                              stroke="#a3a3a3"
                              tick={{ fill: '#a3a3a3' }}
                            />
                            <YAxis 
                              dataKey="y" 
                              label={{ value: result.model.variables[1], angle: -90, position: 'insideLeft' }} 
                              stroke="#a3a3a3"
                              tick={{ fill: '#a3a3a3' }}
                            />
                            <Tooltip 
                              contentStyle={{ backgroundColor: '#0a0a0a', border: '1px solid #262626', color: '#e5e5e5' }}
                              labelStyle={{ color: '#e5e5e5' }}
                            />
                            <Legend wrapperStyle={{ color: '#d4d4d4' }} />
                            {result.model.constraints.map((_, index) => (
                              <Line
                                key={`line-${index}`}
                                type="monotone"
                                dataKey="y"
                                data={generateGraphPoints(result.model).filter(p => p.name === `Restrição ${index + 1}`)}
                                stroke={`hsl(${(index * 360) / result.model.constraints.length}, 70%, 60%)`}
                                dot={false}
                                name={`Restrição ${index + 1}`}
                              />
                            ))}
                            <Line
                              type="monotone"
                              dataKey="y"
                              data={generateGraphPoints(result.model).filter(p => p.name === 'Função Objetivo')}
                              stroke="#e5e5e5"
                              strokeDasharray="5 5"
                              dot={false}
                              name="Função Objetivo"
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}
                  
                  {canRunStandardSimplex(result.model) && (
                      <div className="pt-4 border-t border-neutral-800 mt-4 space-y-3">
                          <h3 className="text-base font-semibold text-neutral-300">Solução via Simplex Padrão:</h3>
                          {!simplexSolution && !simplexError && (
                            <Button
                                onClick={handleRunSimplex}
                                disabled={isCalculatingSimplex}
                                size="sm"
                                className="bg-sky-400 hover:bg-sky-300 text-white"
                            >
                                {isCalculatingSimplex ? (
                                    <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Calculando...</>
                                ) : (
                                    "Resolver com Simplex"
                                )}
                            </Button>
                          )}

                          {simplexSolution && (
                              <div className="mt-3 text-sm space-y-1 bg-sky-950/40 border border-sky-700 p-3 rounded-md">
                                  <p><span className="font-medium">Valor Ótimo (Z):</span> <code className="ml-1 font-mono bg-neutral-800 px-1.5 py-0.5 rounded text-neutral-100">{simplexSolution.Z.toFixed(2)}</code></p>
                                  <p className="font-medium">Valores das Variáveis:</p>
                                  <ul className="list-disc list-outside pl-5">
                                      {Object.entries(simplexSolution.variaveis).map(([variavel, valor]) => (
                                          <li key={variavel}>
                                              <code className="font-mono bg-neutral-800 px-1.5 py-0.5 rounded text-neutral-100">{variavel} = {valor.toFixed(2)}</code>
                                          </li>
                                      ))}
                                  </ul>
                              </div>
                          )}
                          
                           {simplexError && (
                              <div className="mt-3 text-sm text-red-300 bg-red-950/40 border border-red-800 p-3 rounded-md flex items-start">
                                 <AlertCircle className="h-4 w-4 mr-2 flex-shrink-0" />
                                 <span>Erro no cálculo Simplex: {simplexError}</span>
                              </div>
                          )}
                          
                          {simplexStepsLog && (
                               <div className="mt-3">
                                   <Button
                                       variant="outline"
                                       size="sm"
                                       onClick={() => setShowSimplexSteps(!showSimplexSteps)}
                                       className="w-full justify-start text-left text-neutral-300 hover:text-neutral-100 hover:bg-neutral-800 px-3 border-neutral-700"
                                   >
                                       <ChevronsUpDown className="mr-2 h-4 w-4 flex-shrink-0" />
                                       <span className="flex-grow">{showSimplexSteps ? "Ocultar Detalhes do Cálculo" : "Mostrar Detalhes do Cálculo (Tabelas)"}</span>
                                   </Button>
                                   {showSimplexSteps && (
                                       <pre className="mt-2 p-3 border border-neutral-800 bg-neutral-950 rounded-md text-xs text-neutral-300 whitespace-pre-wrap break-words max-h-80 overflow-y-auto font-mono shadow-inner">
                                           {simplexStepsLog}
                                       </pre>
                                   )}
                               </div>
                           )}
                      </div>
                  )}
                  
                  <Button
                    variant={showExplanation ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => setShowExplanation(!showExplanation)}
                    className="w-full justify-start text-left text-sky-400 hover:text-sky-300 hover:bg-neutral-900 px-3 mt-4 pt-4 border-t border-neutral-800"
                  >
                    <BookOpenText className="mr-2 h-4 w-4 flex-shrink-0" />
                    <span className="flex-grow">{showExplanation ? "Ocultar Explicação Detalhada" : "Ver Explicação Detalhada"}</span>
                  </Button>
                  {showExplanation && (
                    <div className="mt-2 mb-4 p-4 border border-neutral-800 bg-neutral-900/60 rounded-md shadow-inner prose prose-sm prose-invert max-w-none">
                       <ReactMarkdown 
                         components={{
                            h1: ({node, ...props}) => <h3 className="text-lg font-semibold mt-4 mb-2 text-sky-300 border-b pb-1 border-neutral-800" {...props} />,
                            h2: ({node, ...props}) => <h4 className="text-md font-semibold mt-3 mb-1 text-sky-200" {...props} />,
                            p: ({node, ...props}) => <p className="mb-3 leading-relaxed text-neutral-200" {...props} />,
                            ul: ({node, ...props}) => <ul className="list-disc pl-5 mb-3 space-y-1 text-neutral-300" {...props} />,
                            strong: ({node, ...props}) => <strong className="font-medium text-neutral-100" {...props} />,
                         }}
                       >{result.explanation}</ReactMarkdown>
                    </div>
                  )}
                </div>

                <DialogFooter className="px-6 py-4 bg-gradient-to-r from-neutral-900 to-neutral-950 border-t border-neutral-800 flex-shrink-0 rounded-b-lg flex items-center justify-between">
                  <p className="text-xs text-neutral-400">
                    Aviso: Resultados gerados por IA podem conter imprecisões. Valide informações críticas.
                  </p>
                  <DialogClose asChild>
                    <Button type="button" variant="outline" className="w-auto flex-shrink-0 border-neutral-700 text-neutral-200 hover:bg-neutral-800">
                      Fechar
                    </Button>
                  </DialogClose>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>

        <div className="text-center mt-6 text-sm text-neutral-400">
          <p>© 2025 FATEC - Ferramenta de Programação Linear • Todos os direitos reservados</p>
        </div>
      </div>
    </main>
  )
}
