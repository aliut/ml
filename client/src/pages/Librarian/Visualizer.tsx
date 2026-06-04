import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import api from '../../lib/axios';
import { motion, AnimatePresence } from 'framer-motion';
import { Terminal } from 'lucide-react';

interface SystemEvent {
  eventType: string;
  source: string;
  target: string;
  status: string;
  payload: any;
  timestamp: string;
  durationMs?: number;
}

interface Node {
  id: string;
  label: string;
  x: number;
  y: number;
  status: 'IDLE' | 'ACTIVE' | 'ERROR' | 'SUCCESS';
}

interface Packet {
  id: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  sourceId: string;
  targetId: string;
  color: string;
  label: string;
}

export const Visualizer = () => {
  const [events, setEvents] = useState<SystemEvent[]>([]);
  const [isConnected, setIsConnected] = useState(false);

  // Nodes Coordinates configuration (re-aligned to be clean and visible)
  const [nodes, setNodes] = useState<Node[]>([
    { id: 'Student Client', label: 'Student Client', x: 100, y: 220, status: 'IDLE' },
    { id: 'Librarian Client', label: 'Librarian Client', x: 100, y: 380, status: 'IDLE' },
    { id: 'Backend Server', label: 'Backend Server', x: 350, y: 300, status: 'IDLE' },
    { id: 'Database', label: 'Database', x: 580, y: 150, status: 'IDLE' },
    { id: 'Context Builder', label: 'Context Builder', x: 580, y: 450, status: 'IDLE' },
    { id: 'AI Engine', label: 'AI Engine (Qwen)', x: 820, y: 450, status: 'IDLE' },
    { id: 'Action Executor', label: 'Action Executor', x: 580, y: 300, status: 'IDLE' },
    { id: 'Notification Service', label: 'Notification Service', x: 350, y: 120, status: 'IDLE' },
    { id: 'Web Scraper', label: 'Web Scraper', x: 820, y: 150, status: 'IDLE' },
    { id: 'Tool Caller', label: 'Tool Caller', x: 820, y: 300, status: 'IDLE' }
  ]);

  const [packets, setPackets] = useState<Packet[]>([]);
  const [pendingStates, setPendingStates] = useState<Record<string, 'PENDING' | 'SUCCESS' | 'ERROR' | null>>({});
  
  // Interactive Showcase States
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Health Metrics
  const [dbOpsCount, setDbOpsCount] = useState(0);
  const [aiLatency, setAiLatency] = useState<number[]>([]);
  const [activeProvider, setActiveProvider] = useState('LMStudio');
  const [toolCallsCount, setToolCallsCount] = useState(0);
  const [ragQueriesCount, setRagQueriesCount] = useState(0);

  // Map arbitrary event source/target names to our nodes
  const mapNodeName = (name: string): string => {
    const clean = name.trim().toLowerCase();
    if (clean.includes('student')) return 'Student Client';
    if (clean.includes('librarian')) return 'Librarian Client';
    if (clean.includes('backend') || clean.includes('server')) return 'Backend Server';
    if (clean.includes('scraper') || clean.includes('web search')) return 'Web Scraper';
    if (clean.includes('database') || clean.includes('borrow') || clean.includes('book') || clean.includes('wishlist') || clean.includes('settings') || clean.includes('stock') || clean.includes('prisma')) return 'Database';
    if (clean.includes('context')) return 'Context Builder';
    if (clean.includes('ai provider') || clean.includes('ai')) return 'AI Provider';
    if (clean.includes('executor') || clean.includes('action')) return 'Action Executor';
    if (clean.includes('notification')) return 'Notification Service';
    return 'Backend Server'; // fallback
  };

  const getConnectionState = (srcId: string, tgtId: string) => {
    // Check if there is an active packet first
    const activePacket = packets.find(p => 
      (p.sourceId === srcId && p.targetId === tgtId) ||
      (p.sourceId === tgtId && p.targetId === srcId)
    );
    if (activePacket) {
      return { active: true, color: activePacket.color };
    }

    // Otherwise, check if the channel is currently executing a PENDING process
    const isAiPending = pendingStates['AI Engine'] === 'PENDING';
    const isDbPending = pendingStates['Database'] === 'PENDING';
    const isExecutorPending = pendingStates['Action Executor'] === 'PENDING';
    const isScraperPending = pendingStates['Web Scraper'] === 'PENDING';
    const isToolPending = pendingStates['Tool Caller'] === 'PENDING';

    if (isScraperPending) {
      if ((srcId === 'AI Engine' && tgtId === 'Web Scraper') || (srcId === 'Web Scraper' && tgtId === 'AI Engine')) {
        return { active: true, color: '#06B6D4' };
      }
      if ((srcId === 'Backend Server' && tgtId === 'Web Scraper') || (srcId === 'Web Scraper' && tgtId === 'Backend Server')) {
        return { active: true, color: '#06B6D4' };
      }
    }

    if (isToolPending) {
      if ((srcId === 'AI Engine' && tgtId === 'Tool Caller') || (srcId === 'Tool Caller' && tgtId === 'AI Engine')) {
        return { active: true, color: '#6366F1' };
      }
      if ((srcId === 'Tool Caller' && tgtId === 'Database') || (srcId === 'Database' && tgtId === 'Tool Caller')) {
        return { active: true, color: '#06B6D4' };
      }
    }

    if (isAiPending) {
      if ((srcId === 'Context Builder' && tgtId === 'AI Engine') || (srcId === 'AI Engine' && tgtId === 'Context Builder')) {
        return { active: true, color: '#6366F1' }; // Indigo
      }
      if ((srcId === 'Backend Server' && tgtId === 'Context Builder') || (srcId === 'Context Builder' && tgtId === 'Backend Server')) {
        return { active: true, color: '#6366F1' };
      }
    }

    if (isDbPending) {
      if ((srcId === 'Backend Server' && tgtId === 'Database') || (srcId === 'Database' && tgtId === 'Backend Server')) {
        return { active: true, color: '#06B6D4' }; // Cyan
      }
      if ((srcId === 'Action Executor' && tgtId === 'Database') || (srcId === 'Database' && tgtId === 'Action Executor')) {
        return { active: true, color: '#06B6D4' };
      }
    }

    if (isExecutorPending) {
      if ((srcId === 'Backend Server' && tgtId === 'Action Executor') || (srcId === 'Action Executor' && tgtId === 'Backend Server')) {
        return { active: true, color: '#6366F1' };
      }
    }

    return { active: false, color: '#1E293B' };
  };

  const getPacketColor = (type: string, status: string): string => {
    if (status === 'ERROR') return '#EC4899'; // Rose/Magenta
    if (type.includes('AI_REQUEST') || type.includes('AI_RESPONSE') || type === 'AI_TOOL_CALL') return '#6366F1'; // Indigo
    if (type === 'AI_RAG_SEARCH' || type === 'AI_TOOL_EXEC' || status === 'SUCCESS') return '#06B6D4'; // Cyan
    return '#6366F1'; // Default Indigo
  };

  const triggerPacketAnimation = (sourceName: string, targetName: string, color: string, label: string) => {
    const mappedSrc = mapNodeName(sourceName);
    const mappedTgt = mapNodeName(targetName);

    const srcNode = nodes.find(n => n.id === mappedSrc);
    const tgtNode = nodes.find(n => n.id === mappedTgt);

    if (!srcNode || !tgtNode) return;

    const packetId = Math.random().toString();
    const newPacket: Packet = {
      id: packetId,
      x: srcNode.x,
      y: srcNode.y,
      targetX: tgtNode.x,
      targetY: tgtNode.y,
      sourceId: srcNode.id,
      targetId: tgtNode.id,
      color,
      label
    };

    setPackets(prev => [...prev, newPacket]);

    // Update source node state to ACTIVE
    setNodes(prev => prev.map(n => n.id === srcNode.id ? { ...n, status: 'ACTIVE' } : n));

    // Slide animation trigger
    setTimeout(() => {
      setPackets(prev =>
        prev.map(p => (p.id === packetId ? { ...p, x: tgtNode.x, y: tgtNode.y } : p))
      );
    }, 50);

    // End animation - pulse target node
    setTimeout(() => {
      setPackets(prev => prev.filter(p => p.id !== packetId));
      setNodes(prev => prev.map(n => {
        if (n.id === tgtNode.id) {
          return { ...n, status: color === '#EC4899' ? 'ERROR' : color === '#06B6D4' ? 'SUCCESS' : 'ACTIVE' };
        }
        return n;
      }));

      // reset target node to idle
      setTimeout(() => {
        setNodes(prev => prev.map(n => n.id === tgtNode.id ? { ...n, status: 'IDLE' } : n));
      }, 1000);
      
      // reset source node to idle
      setNodes(prev => prev.map(n => n.id === srcNode.id ? { ...n, status: 'IDLE' } : n));
    }, 850);
  };

  // Process incoming system event
  const processEvent = (event: SystemEvent) => {
    setEvents(prev => [event, ...prev].slice(0, 30));

    const color = getPacketColor(event.eventType, event.status);
    const label = event.eventType;
    const mappedSrc = mapNodeName(event.source);
    const mappedTgt = mapNodeName(event.target);

    // Track Tool Calls and RAG Queries
    if (event.eventType === 'AI_TOOL_CALL' || event.eventType === 'AI_TOOL_EXEC') {
      setToolCallsCount(prev => prev + 1);
    }
    if (event.eventType === 'AI_RAG_SEARCH') {
      setRagQueriesCount(prev => prev + 1);
    }

    // Track database ops count - increments on DB_QUERY, DB_UPDATE and targets matching Database
    if (
      mappedTgt === 'Database' || 
      event.eventType === 'DB_QUERY' || 
      event.eventType.includes('DB') || 
      event.target.toLowerCase().includes('database') || 
      event.target.toLowerCase().includes('borrow')
    ) {
      setDbOpsCount(prev => prev + 1);
    }

    // Track AI query response latencies
    if (event.eventType === 'AI_RESPONSE' && event.durationMs) {
      setAiLatency(prev => [...prev, event.durationMs!].slice(-10));
    }
    if (event.payload?.provider) {
      setActiveProvider(event.payload.provider);
    }

    // Play flow animation from Source -> Target
    triggerPacketAnimation(event.source, event.target, color, label);

    // Dynamic processing stage glows based on actual pending states
    if (event.eventType === 'AI_RAG_SEARCH' && event.status === 'PENDING') {
      setPendingStates(prev => ({
        ...prev,
        'Web Scraper': 'PENDING',
        'AI Engine': 'PENDING'
      }));
      triggerPacketAnimation('AI Engine', 'Web Scraper', '#06B6D4', 'WEB_SCRAPE');

    } else if (event.eventType === 'AI_RAG_SEARCH') {
      const isSuccess = event.status === 'SUCCESS';
      setPendingStates(prev => ({
        ...prev,
        'Web Scraper': isSuccess ? 'SUCCESS' : 'ERROR',
        'AI Engine': null
      }));
      triggerPacketAnimation('Web Scraper', 'AI Engine', '#06B6D4', 'SCRAPE_DATA');
      setTimeout(() => {
        setPendingStates(prev => ({ ...prev, 'Web Scraper': null }));
      }, 2000);

    } else if (event.eventType === 'AI_TOOL_CALL') {
      setPendingStates(prev => ({
        ...prev,
        'AI Engine': 'PENDING',
        'Tool Caller': 'PENDING'
      }));
      triggerPacketAnimation('AI Engine', 'Tool Caller', '#6366F1', 'CALL_TOOL');
      setTimeout(() => {
        setPendingStates(prev => ({ ...prev, 'AI Engine': null, 'Tool Caller': null }));
      }, 1500);

    } else if (event.eventType === 'AI_TOOL_EXEC') {
      setPendingStates(prev => ({
        ...prev,
        'Database': 'PENDING',
        'Tool Caller': 'PENDING'
      }));
      triggerPacketAnimation('Tool Caller', 'Database', '#06B6D4', 'SQL_QUERY');
      setTimeout(() => {
        setPendingStates(prev => ({ ...prev, 'Database': null, 'Tool Caller': null }));
      }, 1500);

    } else if (event.eventType === 'AI_REQUEST' && event.status === 'PENDING') {
      setPendingStates(prev => ({
        ...prev,
        [mappedSrc]: 'PENDING',
        [mappedTgt]: 'PENDING',
        'Context Builder': 'PENDING'
      }));

      // Cascade packet path for visual richness
      triggerPacketAnimation('Student Client', 'Backend Server', '#6366F1', 'MESSAGE');
      
      setTimeout(() => {
        triggerPacketAnimation('Backend Server', 'Database', '#06B6D4', 'FETCH_CATALOG');
      }, 300);

      setTimeout(() => {
        triggerPacketAnimation('Database', 'Context Builder', '#06B6D4', 'CONTEXT');
      }, 600);

      setTimeout(() => {
        triggerPacketAnimation('Context Builder', 'AI Provider', '#6366F1', 'PROMPT');
      }, 900);

    } else if (event.eventType === 'AI_RESPONSE') {
      const isSuccess = event.status === 'SUCCESS';
      setPendingStates(prev => ({
        ...prev,
        'Backend Server': null,
        'Context Builder': null,
        'Database': isSuccess ? 'SUCCESS' : 'ERROR',
        [mappedSrc]: isSuccess ? 'SUCCESS' : 'ERROR'
      }));
      
      setTimeout(() => {
        setPendingStates(prev => ({ ...prev, [mappedSrc]: null, 'Database': null }));
      }, 2500);

    } else if (event.eventType === 'AI_ACTION' && event.status === 'PENDING') {
      setPendingStates(prev => ({
        ...prev,
        [mappedSrc]: 'PENDING',
        [mappedTgt]: 'PENDING',
        'Database': 'PENDING'
      }));

    } else if (event.eventType === 'AI_ACTION') {
      const isSuccess = event.status === 'SUCCESS';
      setPendingStates(prev => ({
        ...prev,
        [mappedSrc]: isSuccess ? 'SUCCESS' : 'ERROR',
        [mappedTgt]: null,
        'Database': isSuccess ? 'SUCCESS' : 'ERROR'
      }));
      
      setTimeout(() => {
        setPendingStates(prev => ({ ...prev, [mappedSrc]: null, 'Database': null }));
      }, 2500);

    } else if (event.eventType === 'DB_UPDATE' || event.eventType === 'DB_QUERY' || event.eventType === 'BOOK_BORROWED' || event.eventType === 'BOOK_RETURNED') {
      setPendingStates(prev => ({
        ...prev,
        'Database': 'SUCCESS'
      }));
      
      setTimeout(() => {
        setPendingStates(prev => ({ ...prev, 'Database': null }));
      }, 2000);

    } else if (event.eventType === 'SYSTEM_TASK' && event.source === 'Scheduler') {
      setPendingStates(prev => ({
        ...prev,
        'Database': event.status === 'SUCCESS' ? 'SUCCESS' : 'ERROR'
      }));
      
      setTimeout(() => {
        setPendingStates(prev => ({ ...prev, 'Database': null }));
      }, 2000);
    }
  };

  useEffect(() => {
    // Retrieve historical audit logs on first load to seed health metrics
    api.get('/events/recent')
      .then(res => {
        setEvents(res.data.slice(0, 30));
        
        // Parse DB operations count
        const dbCount = res.data.filter((e: any) => 
          e.target.toLowerCase().includes('db') || 
          e.target.toLowerCase().includes('database') || 
          e.target.toLowerCase().includes('borrow') || 
          e.eventType.includes('DB')
        ).length;
        setDbOpsCount(dbCount);

        // Parse tool calls and RAG queries count
        const toolsCount = res.data.filter((e: any) => e.eventType === 'AI_TOOL_CALL' || e.eventType === 'AI_TOOL_EXEC').length;
        setToolCallsCount(toolsCount);

        const ragCount = res.data.filter((e: any) => e.eventType === 'AI_RAG_SEARCH').length;
        setRagQueriesCount(ragCount);
        
        // Parse AI query response time averages
        const latencies = res.data
          .filter((e: any) => e.eventType === 'AI_RESPONSE' && e.durationMs)
          .map((e: any) => e.durationMs);
        setAiLatency(latencies.slice(-10));
      })
      .catch(console.error);

    // Fetch active settings to show AI provider details
    api.get('/settings')
      .then(res => {
        if (res.data) {
          setActiveProvider(res.data.activeAIProvider);
        }
      })
      .catch(console.error);

    // Socket.io connection setup
    const socket = io('http://localhost:3000');
    setIsConnected(true);

    socket.on('connect', () => setIsConnected(true));
    socket.on('disconnect', () => setIsConnected(false));
    
    socket.on('system_event', (event: SystemEvent) => {
      processEvent(event);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const averageLatency = aiLatency.length > 0 
    ? Math.round(aiLatency.reduce((a, b) => a + b, 0) / aiLatency.length)
    : 0;

  // Render connection paths with glowing traces and animations
  const renderConnection = (srcId: string, tgtId: string, x1: number, y1: number, x2: number, y2: number) => {
    const connState = getConnectionState(srcId, tgtId);
    
    if (connState.active) {
      return (
        <g key={`${srcId}-${tgtId}`}>
          {/* Glowing background path filter */}
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={connState.color} strokeWidth="4" strokeLinecap="round" opacity="0.3" filter="url(#blur-glow)" />
          {/* Main dashed packet trail */}
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={connState.color} strokeWidth="2" strokeLinecap="round" className="packet-trail" />
        </g>
      );
    }
    return (
      <line key={`${srcId}-${tgtId}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#1E293B" strokeWidth="1.5" strokeLinecap="round" style={{ transition: 'stroke 0.3s' }} opacity="0.25" />
    );
  };

  const getNodeClassName = (node: Node) => {
    const isSendingOrReceiving = packets.some(p => p.sourceId === node.id || p.targetId === node.id);
    const activeState = pendingStates[node.id] || node.status;
    let borderStyles = 'border-white/[0.08] bg-[#0A0E23]/90';
    let scaleStyle = '';
    let animClass = '';

    if (activeState === 'ERROR') {
      borderStyles = 'border-accent-rose bg-accent-rose/10 shadow-[0_0_30px_rgba(236,72,153,0.25)]';
      scaleStyle = 'scale-[1.03]';
      animClass = 'pulse-error';
    } else if (activeState === 'SUCCESS') {
      borderStyles = 'border-accent-cyan bg-accent-cyan/10 shadow-[0_0_30px_rgba(6,182,212,0.25)]';
      scaleStyle = 'scale-[1.03]';
      animClass = 'pulse-success';
    } else if (activeState === 'PENDING' || activeState === 'ACTIVE' || isSendingOrReceiving) {
      borderStyles = 'border-accent-indigo bg-accent-indigo/10 shadow-[0_0_30px_rgba(99,102,241,0.25)]';
      scaleStyle = 'scale-[1.03]';
      animClass = 'pulse-active';
    }

    if (selectedNodeId === node.id) {
      borderStyles = 'border-accent-gold bg-accent-gold/5 shadow-[0_0_30px_rgba(212,175,55,0.25)]';
    }

    return `absolute px-5 py-3.5 rounded-2xl border z-20 text-center select-none transition-all duration-300 backdrop-blur-md ${borderStyles} ${scaleStyle} ${animClass}`;
  };

  const getNodeStatusLabel = (node: Node) => {
    const isSendingOrReceiving = packets.some(p => p.sourceId === node.id || p.targetId === node.id);
    const activeState = pendingStates[node.id] || node.status;
    if (activeState === 'ERROR') return 'ERROR';
    if (activeState === 'SUCCESS') return 'SUCCESS';
    if (activeState === 'PENDING' || activeState === 'ACTIVE' || isSendingOrReceiving) return 'PROCESSING';
    return 'STANDBY';
  };

  const getHoverDescription = (id: string) => {
    switch (id) {
      case 'Student Client': return 'Portal interface triggering search parameters, checkout events, and AI requests.';
      case 'Librarian Client': return 'Console interface managing inventory sheets, catalog rows, and borrow requests approvals.';
      case 'Backend Server': return 'Node.js Express API verifying sessions, routing database calls, and piping Socket.IO telemetry.';
      case 'Database': return 'SQLite client holding persistent users accounts, indexed titles, borrows logs, and notifications tables.';
      case 'Context Builder': return 'Collects catalog and borrowing conditions to assemble prompt payloads.';
      case 'AI Provider': return 'Generative language model executing conversational responses and function calls.';
      case 'Action Executor': return 'Parses intent targets to execute database changes dynamically.';
      case 'Notification Service': return 'Dispatches real-time alerts to clients via web sockets.';
      default: return 'Core engine module.';
    }
  };

  // Find details for clicked node
  const getSelectedNodeDetails = () => {
    if (!selectedNodeId) return null;
    
    // Find last relevant event for this node
    const relevantEvents = events.filter(e => 
      mapNodeName(e.source) === selectedNodeId || mapNodeName(e.target) === selectedNodeId
    );
    const lastEvent = relevantEvents[0];
    
    return {
      nodeId: selectedNodeId,
      hoverText: getHoverDescription(selectedNodeId),
      lastEvent: lastEvent ? {
        type: lastEvent.eventType,
        status: lastEvent.status,
        time: new Date(lastEvent.timestamp).toLocaleTimeString(),
        payload: lastEvent.payload ? (typeof lastEvent.payload === 'string' ? lastEvent.payload : JSON.stringify(lastEvent.payload)) : null
      } : null
    };
  };

  // Get simple single line log description for clicked node
  const getSingleLineLog = (): string => {
    if (!selectedNodeId) return 'Click on any system node to inspect its single-line telemetry log.';
    
    const relevantEvents = events.filter(e => 
      mapNodeName(e.source) === selectedNodeId || mapNodeName(e.target) === selectedNodeId
    );
    const lastEvent = relevantEvents[0];

    if (!lastEvent) return `Node [${selectedNodeId}] is currently IDLE. No operations recorded this session.`;

    const time = new Date(lastEvent.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const statusLabel = lastEvent.status === 'PENDING' ? 'PROCESSING' : lastEvent.status === 'SUCCESS' ? 'COMPLETED' : 'FAILED';

    let payloadSummary = '';
    if (lastEvent.payload) {
      const payload = typeof lastEvent.payload === 'string' ? JSON.parse(lastEvent.payload) : lastEvent.payload;
      if (payload.action) payloadSummary = ` -> Action: ${payload.action}`;
      else if (payload.model) payloadSummary = ` -> Table: ${payload.model}`;
      else if (payload.provider) payloadSummary = ` -> Provider: ${payload.provider}`;
      else if (payload.error) payloadSummary = ` -> Err: ${payload.error}`;
    }

    return `[${time}] [${selectedNodeId}] EVENT: ${lastEvent.eventType} (${statusLabel})${payloadSummary}`;
  };

  const selectedNodeDetails = getSelectedNodeDetails();

  return (
    <div className="flex flex-col lg:flex-row bg-dark-obsidian min-h-[calc(100vh-65px)] text-white overflow-hidden font-mono">
      {/* Visualizer Canvas Area */}
      <div className="flex-1 p-6 sm:p-8 flex flex-col justify-between h-[calc(100vh-65px)] relative">
        <div>
          <div className="flex justify-between items-center border-b border-white/[0.06] pb-4">
            <div>
              <h1 className="font-display text-2xl font-extrabold text-gradient-cosmic tracking-wide">Live Engine Network</h1>
              <p className="text-[10px] text-slate-500 mt-1 uppercase tracking-widest">Real-time socket.io trace network & database telemetry</p>
            </div>
            <div className="flex items-center space-x-3">
              <span className="w-2 h-2 rounded-full bg-accent-cyan animate-ping"></span>
              <span className={`text-[10px] font-mono font-bold px-3 py-1 rounded-full uppercase tracking-wider border ${
                isConnected 
                  ? 'bg-accent-cyan/10 text-accent-cyan border-accent-cyan/20' 
                  : 'bg-accent-rose/10 text-accent-rose border-accent-rose/20'
              }`}>
                {isConnected ? 'Socket Active' : 'Offline'}
              </span>
            </div>
          </div>
        </div>

        {/* The Animated Canvas Map */}
        <div className="flex-1 relative bg-navy/10 cyber-grid border border-white/[0.06] rounded-2xl my-6 overflow-hidden flex items-center justify-center shadow-[inset_0_4px_40px_rgba(0,0,0,0.8)]">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(99,102,241,0.05),transparent)] pointer-events-none"></div>
          
          {/* Static SVG paths connecting the nodes */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none select-none">
            <defs>
              <filter id="blur-glow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="5" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>
            </defs>

            {/* Render connections */}
            {renderConnection('Student Client', 'Backend Server', 100, 220, 350, 300)}
            {renderConnection('Librarian Client', 'Backend Server', 100, 380, 350, 300)}
            {renderConnection('Backend Server', 'Notification Service', 350, 300, 350, 120)}
            {renderConnection('Backend Server', 'Database', 350, 300, 580, 150)}
            {renderConnection('Backend Server', 'Context Builder', 350, 300, 580, 450)}
            {renderConnection('Context Builder', 'AI Provider', 580, 450, 800, 450)}
            {renderConnection('Backend Server', 'Action Executor', 350, 300, 580, 300)}
            {renderConnection('Action Executor', 'Database', 580, 300, 580, 150)}
            {renderConnection('Notification Service', 'Student Client', 350, 120, 100, 220)}
            {renderConnection('Notification Service', 'Librarian Client', 350, 120, 100, 380)}
            {renderConnection('Backend Server', 'Web Scraper', 350, 300, 800, 280)}
            {renderConnection('Web Scraper', 'Context Builder', 800, 280, 580, 450)}
          </svg>

          {/* Gliding Packets */}
          {packets.map(p => (
            <div
              key={p.id}
              className="absolute w-3.5 h-3.5 rounded-full z-30 transition-all duration-[800ms] ease-out flex items-center justify-center"
              style={{
                left: `${p.x}px`,
                top: `${p.y}px`,
                transform: 'translate(-50%, -50%)',
                backgroundColor: p.color,
                boxShadow: `0 0 15px ${p.color}, 0 0 5px ${p.color}`
              }}
            >
              <span className="absolute -top-7 text-[8px] bg-dark-obsidian/95 px-2 py-0.5 rounded-md border border-white/[0.08] text-slate-300 uppercase tracking-widest font-bold font-mono whitespace-nowrap z-40 shadow-lg">
                {p.label}
              </span>
            </div>
          ))}

          {/* Nodes */}
          {nodes.map(n => {
            const activeState = pendingStates[n.id] || n.status;
            return (
              <motion.div
                key={n.id}
                onClick={() => setSelectedNodeId(selectedNodeId === n.id ? null : n.id)}
                onMouseEnter={() => setHoveredNode(n.id)}
                onMouseLeave={() => setHoveredNode(null)}
                className={`${getNodeClassName(n)} cursor-pointer group`}
                style={{
                  left: `${n.x}px`,
                  top: `${n.y}px`,
                  transform: 'translate(-50%, -50%)',
                  width: '160px'
                }}
              >
                <h4 className="text-[11px] font-bold text-slate-200 tracking-wide group-hover:text-accent-gold transition-colors">{n.label}</h4>
                <span className={`text-[8px] font-bold font-mono tracking-widest mt-1.5 block uppercase ${
                  activeState === 'ACTIVE' || getNodeStatusLabel(n) === 'PROCESSING' ? 'text-accent-indigo' :
                  activeState === 'ERROR' ? 'text-accent-rose' :
                  activeState === 'SUCCESS' ? 'text-accent-cyan' :
                  'text-slate-500'
                }`}>
                  {getNodeStatusLabel(n)}
                </span>

                {/* Hover Tooltip description overlay */}
                {hoveredNode === n.id && (
                  <div className="absolute top-[105%] left-1/2 -translate-x-1/2 w-52 bg-dark-obsidian/95 text-slate-400 text-[9px] p-2.5 rounded-xl border border-white/[0.08] shadow-2xl z-50 text-left normal-case font-sans pointer-events-none leading-relaxed">
                    {getHoverDescription(n.id)}
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>

        {/* Highlighted Single-Line Telemetry Log Bar */}
        <div className="bg-navy/20 border border-white/[0.06] rounded-xl p-3.5 mb-4 flex items-center space-x-3 backdrop-blur-md shadow-lg">
          <Terminal className="w-4 h-4 text-accent-gold animate-pulse flex-shrink-0" />
          <div className="text-[10px] text-slate-300 font-mono flex-1 overflow-hidden truncate">
            {getSingleLineLog()}
          </div>
        </div>

        {/* Recent trace stream logs panel */}
        <div className="glass-panel border border-white/[0.06] rounded-2xl p-5 h-44 flex flex-col justify-between backdrop-blur-md">
          <div className="text-[10px] text-accent-indigo border-b border-white/[0.06] pb-2 uppercase font-bold tracking-widest flex items-center justify-between font-sans">
            <span>Trace Stream Audit Logs</span>
            <span className="text-[9px] text-slate-500 font-mono italic">Real-time socket broadcasting...</span>
          </div>
          <div className="flex-1 overflow-y-auto mt-2.5 space-y-2 pr-1">
            {events.length === 0 ? (
              <div className="text-slate-600 text-center py-6 text-[10px]">No operations recorded. Perform queries, AI actions, or borrow requests...</div>
            ) : (
              events.map((evt, idx) => (
                <div key={idx} className="flex justify-between items-start text-slate-400 font-mono text-[10px] py-1 border-b border-white/[0.02] last:border-0">
                  <span className="leading-relaxed">
                    <span className="text-slate-600">[{new Date(evt.timestamp).toLocaleTimeString()}]</span>
                    <span className="text-accent-indigo font-bold"> {evt.eventType}</span>:
                    <span className="text-purple-400"> {evt.source}</span> &rarr;
                    <span className="text-blue-400"> {evt.target}</span>
                  </span>
                  <span className={`font-bold text-[8px] px-1.5 py-0.5 rounded border uppercase tracking-wider ${
                    evt.status === 'SUCCESS' ? 'bg-accent-cyan/10 text-accent-cyan border-accent-cyan/20' :
                    evt.status === 'ERROR' ? 'bg-accent-rose/10 text-accent-rose border-accent-rose/20' :
                    'bg-white/[0.02] text-slate-500 border-white/[0.04]'
                  }`}>
                    {evt.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* System Health Panel Sidebar */}
      <aside className="w-full lg:w-80 bg-navy/40 border-t lg:border-t-0 lg:border-l border-white/[0.06] p-6 flex flex-col justify-between h-[calc(100vh-65px)] overflow-y-auto backdrop-blur-md">
        <div className="space-y-6">
          <div>
            <h2 className="font-display text-gradient-cosmic text-lg font-bold tracking-wide">System Health</h2>
            <p className="text-[9px] text-slate-500 font-mono uppercase mt-0.5">Diagnose core engine metrics</p>
          </div>

          {/* Detailed Node Inspector View (updated on click) */}
          <AnimatePresence mode="wait">
            {selectedNodeDetails ? (
              <motion.div 
                key={selectedNodeDetails.nodeId}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="bg-accent-indigo/[0.03] border border-accent-indigo/20 p-4.5 rounded-2xl space-y-3.5 relative"
              >
                <button 
                  onClick={() => setSelectedNodeId(null)} 
                  className="absolute top-3 right-3 text-slate-500 hover:text-white text-xs font-bold"
                  title="Close Inspector"
                >
                  ✕
                </button>
                <div>
                  <span className="text-[8px] uppercase font-bold tracking-wider text-accent-gold block font-sans">Selected Node</span>
                  <span className="text-sm font-bold text-white block mt-0.5 font-sans">{selectedNodeDetails.nodeId}</span>
                </div>
                <p className="text-[10px] text-slate-400 font-sans leading-relaxed border-t border-white/[0.04] pt-2">
                  {selectedNodeDetails.hoverText}
                </p>
                
                {selectedNodeDetails.nodeId === 'AI Provider' && (
                  <div className="border-t border-white/[0.04] pt-2.5 space-y-2 text-[9px]">
                    <span className="uppercase font-bold tracking-wider text-accent-gold block font-sans">Hybrid Model Telemetry</span>
                    <div className="grid grid-cols-2 gap-2 mt-1">
                      <div className="bg-black/45 border border-white/[0.04] p-2 rounded-xl text-center">
                        <span className="text-slate-500 block uppercase text-[7px] font-sans">Tool Calls</span>
                        <span className="text-accent-indigo font-mono font-bold text-sm">{toolCallsCount}</span>
                      </div>
                      <div className="bg-black/45 border border-white/[0.04] p-2 rounded-xl text-center">
                        <span className="text-slate-500 block uppercase text-[7px] font-sans">RAG Queries</span>
                        <span className="text-accent-cyan font-mono font-bold text-sm">{ragQueriesCount}</span>
                      </div>
                    </div>
                    <span className="text-[7.5px] text-slate-500 italic block mt-1 font-sans">
                      Routes exact terms to Database Tools and conceptual queries to Web Scraper (RAG).
                    </span>
                  </div>
                )}
                
                <div className="border-t border-white/[0.04] pt-2 space-y-1.5 text-[9px] font-mono">
                  <span className="uppercase font-bold tracking-wider text-slate-500 block font-sans">Last Transaction Detail</span>
                  {selectedNodeDetails.lastEvent ? (
                    <div className="space-y-1 text-slate-300">
                      <div className="flex justify-between">
                        <span>Event Type:</span>
                        <span className="text-accent-indigo font-bold">{selectedNodeDetails.lastEvent.type}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Status:</span>
                        <span className={selectedNodeDetails.lastEvent.status === 'SUCCESS' ? 'text-accent-cyan font-bold' : 'text-accent-rose font-bold'}>
                          {selectedNodeDetails.lastEvent.status}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Timestamp:</span>
                        <span className="text-slate-500">{selectedNodeDetails.lastEvent.time}</span>
                      </div>
                      {selectedNodeDetails.lastEvent.payload && (
                        <div className="mt-2 bg-black/45 p-2 rounded border border-white/[0.04] overflow-x-auto select-all max-h-24 leading-normal text-[8px]">
                          {selectedNodeDetails.lastEvent.payload}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-slate-600 block">No transaction data recorded.</span>
                  )}
                </div>
              </motion.div>
            ) : (
              <div className="bg-white/[0.01] border border-white/[0.04] p-4.5 rounded-2xl text-[10px] text-slate-400 font-sans text-center leading-relaxed">
                💡 <span className="font-bold text-accent-gold">Interactive Engine:</span> Click any node inside the canvas to inspect its diagnostics telemetry and last processed event details instantly.
              </div>
            )}
          </AnimatePresence>

          {/* Health Telemetry stats */}
          <div className="space-y-3.5">
            {/* Server Online Status */}
            <div className="bg-black/30 p-4 rounded-xl border border-white/[0.04] space-y-1.5">
              <span className="text-slate-500 text-[8px] uppercase font-bold tracking-wider font-sans">Socket status</span>
              <div className="flex items-center space-x-2">
                <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-accent-cyan animate-pulse' : 'bg-accent-rose'}`}></span>
                <span className="font-bold text-white text-xs">{isConnected ? 'ONLINE' : 'OFFLINE'}</span>
              </div>
            </div>

            {/* AI Provider Latency status */}
            <div className="bg-black/30 p-4 rounded-xl border border-white/[0.04] space-y-1.5">
              <span className="text-slate-500 text-[8px] uppercase font-bold tracking-wider font-sans">AI provider config</span>
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-white">{activeProvider}</span>
                <span className="text-accent-indigo font-bold">{averageLatency > 0 ? `${averageLatency}ms` : 'N/A'}</span>
              </div>
              <span className="text-[8px] text-slate-500 block font-sans">Avg latency (latest 10 responses)</span>
            </div>

            {/* Database Operation Count (Traced!) */}
            <div className="bg-black/30 p-4 rounded-xl border border-white/[0.04] space-y-1.5">
              <span className="text-slate-500 text-[8px] uppercase font-bold tracking-wider font-sans">Database Accesses (Traced)</span>
              <p className="text-2xl font-bold text-white tracking-tight">{dbOpsCount}</p>
              <span className="text-[8px] text-slate-500 block font-sans">PRISMA client query events</span>
            </div>

            {/* Active User Sessions */}
            <div className="bg-black/30 p-4 rounded-xl border border-white/[0.04] space-y-1.5">
              <span className="text-slate-500 text-[8px] uppercase font-bold tracking-wider font-sans">Total Requests Logs</span>
              <p className="text-2xl font-bold text-white tracking-tight">{events.length}</p>
              <span className="text-[8px] text-slate-500 block font-sans">Audits count this session</span>
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-white/[0.04] text-[9px] text-slate-600 leading-relaxed font-mono mt-6">
          * WebSocket trace hooks to standard `system_event` broadcaster.
        </div>
      </aside>
    </div>
  );
};
