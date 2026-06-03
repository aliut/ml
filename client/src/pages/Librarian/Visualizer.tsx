import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import api from '../../lib/axios';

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

  // Nodes Coordinates configuration
  const [nodes, setNodes] = useState<Node[]>([
    { id: 'Student Client', label: 'Student Client', x: 100, y: 220, status: 'IDLE' },
    { id: 'Librarian Client', label: 'Librarian Client', x: 100, y: 380, status: 'IDLE' },
    { id: 'Backend Server', label: 'Backend Server', x: 350, y: 300, status: 'IDLE' },
    { id: 'Database', label: 'Database', x: 580, y: 150, status: 'IDLE' },
    { id: 'Context Builder', label: 'Context Builder', x: 580, y: 450, status: 'IDLE' },
    { id: 'AI Provider', label: 'AI Provider', x: 800, y: 450, status: 'IDLE' },
    { id: 'Action Executor', label: 'Action Executor', x: 580, y: 300, status: 'IDLE' },
    { id: 'Notification Service', label: 'Notification Service', x: 350, y: 120, status: 'IDLE' }
  ]);

  const [packets, setPackets] = useState<Packet[]>([]);
  const [pendingStates, setPendingStates] = useState<Record<string, 'PENDING' | 'SUCCESS' | 'ERROR' | null>>({});
  
  // Interactive Showcase States
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [selectedNodeDetails, setSelectedNodeDetails] = useState<{
    nodeId: string;
    hoverText: string;
    lastEvent: {
      type: string;
      status: string;
      time: string;
      payload: string | null;
    } | null;
  } | null>(null);

  // Health Metrics
  const [dbOpsCount, setDbOpsCount] = useState(0);
  const [aiLatency, setAiLatency] = useState<number[]>([]);
  const [activeProvider, setActiveProvider] = useState('LMStudio');

  // Map arbitrary event source/target names to our 8 nodes
  const mapNodeName = (name: string): string => {
    const clean = name.trim().toLowerCase();
    if (clean.includes('student')) return 'Student Client';
    if (clean.includes('librarian')) return 'Librarian Client';
    if (clean.includes('backend') || clean.includes('server')) return 'Backend Server';
    if (clean.includes('database') || clean.includes('borrow') || clean.includes('book') || clean.includes('wishlist') || clean.includes('settings') || clean.includes('stock')) return 'Database';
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
    const isAiPending = pendingStates['AI Provider'] === 'PENDING';
    const isDbPending = pendingStates['Database'] === 'PENDING';
    const isExecutorPending = pendingStates['Action Executor'] === 'PENDING';

    if (isAiPending) {
      if ((srcId === 'Context Builder' && tgtId === 'AI Provider') || (srcId === 'AI Provider' && tgtId === 'Context Builder')) {
        return { active: true, color: '#D4AF37' };
      }
      if ((srcId === 'Backend Server' && tgtId === 'Context Builder') || (srcId === 'Context Builder' && tgtId === 'Backend Server')) {
        return { active: true, color: '#D4AF37' };
      }
    }

    if (isDbPending) {
      if ((srcId === 'Backend Server' && tgtId === 'Database') || (srcId === 'Database' && tgtId === 'Backend Server')) {
        return { active: true, color: '#3B82F6' };
      }
      if ((srcId === 'Action Executor' && tgtId === 'Database') || (srcId === 'Database' && tgtId === 'Action Executor')) {
        return { active: true, color: '#3B82F6' };
      }
    }

    if (isExecutorPending) {
      if ((srcId === 'Backend Server' && tgtId === 'Action Executor') || (srcId === 'Action Executor' && tgtId === 'Backend Server')) {
        return { active: true, color: '#D4AF37' };
      }
    }

    return { active: false, color: '#1E293B' };
  };

  const getPacketColor = (type: string, status: string): string => {
    if (status === 'ERROR') return '#EF4444'; // Red
    if (type.includes('AI_REQUEST') || type.includes('AI_RESPONSE')) return '#D4AF37'; // Gold/Amber
    if (status === 'SUCCESS') return '#10B981'; // Green
    return '#3B82F6'; // Blue for general query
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
          return { ...n, status: color === '#EF4444' ? 'ERROR' : color === '#10B981' ? 'SUCCESS' : 'ACTIVE' };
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

    // Track database ops count
    if (mappedTgt === 'Database' || event.eventType.includes('DB') || event.target.toLowerCase().includes('database') || event.target.toLowerCase().includes('borrow')) {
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
    if (event.eventType === 'AI_REQUEST' && event.status === 'PENDING') {
      setPendingStates(prev => ({
        ...prev,
        [mappedSrc]: 'PENDING',
        [mappedTgt]: 'PENDING',
        'Context Builder': 'PENDING'
      }));

      // Cascade packet path for visual richness
      triggerPacketAnimation('Student Client', 'Backend Server', '#3B82F6', 'MESSAGE');
      
      setTimeout(() => {
        triggerPacketAnimation('Backend Server', 'Database', '#3B82F6', 'FETCH_CATALOG');
      }, 300);

      setTimeout(() => {
        triggerPacketAnimation('Database', 'Context Builder', '#3B82F6', 'CONTEXT');
      }, 600);

      setTimeout(() => {
        triggerPacketAnimation('Context Builder', 'AI Provider', '#D4AF37', 'PROMPT');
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

    } else if (event.eventType === 'DB_UPDATE' || event.eventType === 'BOOK_BORROWED' || event.eventType === 'BOOK_RETURNED') {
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
        // Parse DB operations
        const dbCount = res.data.filter((e: any) => e.target.toLowerCase().includes('db') || e.target.toLowerCase().includes('borrow') || e.eventType.includes('DB_UPDATE')).length;
        setDbOpsCount(dbCount);
        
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
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={connState.color} strokeWidth="5" strokeLinecap="round" opacity="0.4" filter="url(#blur-glow)" />
          {/* Main dashed packet trail */}
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={connState.color} strokeWidth="2.5" strokeLinecap="round" className="packet-trail" />
        </g>
      );
    }
    return (
      <line key={`${srcId}-${tgtId}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#1E293B" strokeWidth="2" strokeLinecap="round" style={{ transition: 'stroke 0.3s' }} opacity="0.3" />
    );
  };

  const getNodeClassName = (node: Node) => {
    const isSendingOrReceiving = packets.some(p => p.sourceId === node.id || p.targetId === node.id);
    const activeState = pendingStates[node.id] || node.status;
    let borderStyles = 'border-gray-800 bg-[#1C1E26]/90';
    let scaleStyle = '';
    let animClass = '';

    if (activeState === 'ERROR') {
      borderStyles = 'border-red-500 bg-red-950/30 shadow-[0_0_30px_rgba(239,68,68,0.35)]';
      scaleStyle = 'scale-105';
      animClass = 'pulse-error';
    } else if (activeState === 'SUCCESS') {
      borderStyles = 'border-green-500 bg-green-950/30 shadow-[0_0_30px_rgba(16,185,129,0.35)]';
      scaleStyle = 'scale-105';
      animClass = 'pulse-success';
    } else if (activeState === 'PENDING' || activeState === 'ACTIVE' || isSendingOrReceiving) {
      borderStyles = 'border-[#D4AF37] bg-[#D4AF37]/15 shadow-[0_0_30px_rgba(212,175,55,0.35)]';
      scaleStyle = 'scale-105';
      animClass = 'pulse-active';
    }

    return `absolute px-5 py-4 rounded-2xl border z-20 text-center select-none transition-all duration-300 backdrop-blur-md ${borderStyles} ${scaleStyle} ${animClass}`;
  };

  const getNodeStatusLabel = (node: Node) => {
    const isSendingOrReceiving = packets.some(p => p.sourceId === node.id || p.targetId === node.id);
    const activeState = pendingStates[node.id] || node.status;
    if (activeState === 'ERROR') return 'ERROR';
    if (activeState === 'SUCCESS') return 'SUCCESS';
    if (activeState === 'PENDING' || activeState === 'ACTIVE' || isSendingOrReceiving) return 'PROCESSING';
    return 'STANDBY';
  };

  return (
    <div className="flex bg-[#0A1128] min-h-screen text-white overflow-hidden font-mono">
      {/* Visualizer Canvas Area */}
      <div className="flex-1 p-8 flex flex-col justify-between h-screen relative">
        <div>
          <div className="flex justify-between items-center border-b border-gray-800/80 pb-4">
            <div>
              <h1 className="font-serif text-4xl text-[#D4AF37] font-bold tracking-wide">Live System Engine Visualizer</h1>
              <p className="text-xs text-gray-400 mt-1.5 uppercase tracking-widest">Real-time socket.io trace network & micro-interactions</p>
            </div>
            <div className="flex items-center space-x-3">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-ping"></span>
              <span className={`text-xs font-mono font-bold px-4 py-1.5 rounded-full uppercase tracking-wider ${
                isConnected ? 'bg-green-500/10 text-green-400 border border-green-500/30' : 'bg-red-500/10 text-red-400 border border-red-500/30'
              }`}>
                {isConnected ? 'Active Socket: Connected' : 'Offline'}
              </span>
            </div>
          </div>
        </div>

        {/* The Animated Canvas Map */}
        <div className="flex-1 relative bg-[#070D1F]/95 cyber-grid border border-gray-800/80 rounded-2xl my-6 overflow-hidden flex items-center justify-center shadow-[inset_0_4px_40px_rgba(0,0,0,0.95)]">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(20,35,70,0.55),transparent)] pointer-events-none"></div>
          {/* Static SVG paths connecting the nodes */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none select-none">
            <defs>
              <filter id="blur-glow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="6" result="blur" />
                <feComposite in="SourceGraphic" in2="blur" operator="over" />
              </filter>
            </defs>

            {/* Render all paths dynamically */}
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
          </svg>

          {/* Gliding Packets */}
          {packets.map(p => (
            <div
              key={p.id}
              className="absolute w-4 h-4 rounded-full z-30 transition-all duration-[800ms] ease-out flex items-center justify-center"
              style={{
                left: `${p.x}px`,
                top: `${p.y}px`,
                transform: 'translate(-50%, -50%)',
                backgroundColor: p.color,
                boxShadow: `0 0 20px ${p.color}, 0 0 8px ${p.color}`
              }}
            >
              <span className="absolute -top-7 text-[9px] bg-black/90 px-2 py-0.5 rounded-md border border-gray-800 text-gray-200 uppercase tracking-widest font-bold font-mono whitespace-nowrap z-40 shadow-lg">
                {p.label}
              </span>
            </div>
          ))}

          {/* Nodes */}
          {nodes.map(n => {
            const activeState = pendingStates[n.id] || n.status;
            
            // Generate contextual hover helper descriptions
            const getHoverDescription = (id: string) => {
              switch (id) {
                case 'Student Client': return 'Student Portal client UI panel routing queries and requests.';
                case 'Librarian Client': return 'Librarian administration workspace orchestrating catalog overrides.';
                case 'Backend Server': return 'Express application server validating tokens, sessions, and routes.';
                case 'Database': return 'SQLite database housing indexed books, borrow requests, settings, and users.';
                case 'Context Builder': return 'Collects catalog and borrowing conditions to assemble prompt payloads.';
                case 'AI Provider': return 'Generative language model executing conversational responses and function calls.';
                case 'Action Executor': return 'Parses intent targets to execute database changes dynamically.';
                case 'Notification Service': return 'Dispatches real-time alerts to clients via web sockets.';
                default: return 'Core engine module.';
              }
            };

            // Find last relevant event for this node
            const relevantEvents = events.filter(e => 
              mapNodeName(e.source) === n.id || mapNodeName(e.target) === n.id
            );
            const lastEvent = relevantEvents[0];

            return (
              <div
                key={n.id}
                onClick={() => setSelectedNodeDetails({
                  nodeId: n.id,
                  hoverText: getHoverDescription(n.id),
                  lastEvent: lastEvent ? {
                    type: lastEvent.eventType,
                    status: lastEvent.status,
                    time: new Date(lastEvent.timestamp).toLocaleTimeString(),
                    payload: lastEvent.payload ? (typeof lastEvent.payload === 'string' ? lastEvent.payload : JSON.stringify(lastEvent.payload)) : null
                  } : null
                })}
                onMouseEnter={() => setHoveredNode(n.id)}
                onMouseLeave={() => setHoveredNode(null)}
                className={`${getNodeClassName(n)} cursor-pointer group`}
                style={{
                  left: `${n.x}px`,
                  top: `${n.y}px`,
                  transform: 'translate(-50%, -50%)',
                  width: '170px'
                }}
                title="Click to view node state & telemetry log"
              >
                <h4 className="text-xs font-bold text-white tracking-wide group-hover:text-[#D4AF37] transition-colors">{n.label}</h4>
                <span className={`text-[8px] font-bold font-mono tracking-widest mt-2 block uppercase ${
                  activeState === 'ACTIVE' || getNodeStatusLabel(n) === 'PROCESSING' ? 'text-[#D4AF37]' :
                  activeState === 'ERROR' ? 'text-red-400' :
                  activeState === 'SUCCESS' ? 'text-green-400' :
                  'text-gray-500'
                }`}>
                  {getNodeStatusLabel(n)}
                </span>

                {/* Micro hover overlay description */}
                {hoveredNode === n.id && (
                  <div className="absolute top-[102%] left-1/2 -translate-x-1/2 w-56 bg-black/95 text-gray-300 text-[9px] p-2.5 rounded-lg border border-[#D4AF37]/35 shadow-2xl z-50 text-left normal-case font-sans pointer-events-none leading-relaxed">
                    {getHoverDescription(n.id)}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Recent trace records scrolling feed alongside canvas */}
        <div className="bg-[#1C1E26]/90 border border-gray-800/80 rounded-2xl p-6 h-52 flex flex-col justify-between backdrop-blur-md">
          <div className="text-xs text-[#D4AF37] border-b border-gray-800/60 pb-2 uppercase font-bold tracking-widest flex items-center justify-between">
            <span>Trace Stream Audit Logs</span>
            <span className="text-[10px] text-gray-500 font-mono italic">Broadcasting events...</span>
          </div>
          <div className="flex-1 overflow-y-auto mt-3 space-y-2 max-h-36 pr-2">
            {events.length === 0 ? (
              <div className="text-gray-600 text-center py-8 text-xs">System idle. Trigger database changes, chat interactions, or borrows to stream live traces...</div>
            ) : (
              events.map((evt, idx) => (
                <div key={idx} className="flex justify-between items-start text-gray-300 font-mono text-[11px] py-1 border-b border-gray-800/20 last:border-0">
                  <span className="leading-relaxed">
                    <span className="text-gray-500">[{new Date(evt.timestamp).toLocaleTimeString()}]</span>
                    <span className="text-[#D4AF37] font-semibold"> {evt.eventType}</span>:
                    <span className="text-purple-400"> {evt.source}</span> &rarr;
                    <span className="text-blue-400"> {evt.target}</span>
                  </span>
                  <span className={`font-bold text-[10px] px-2 py-0.5 rounded font-mono ${
                    evt.status === 'SUCCESS' ? 'bg-green-500/10 text-green-400 border border-green-500/20' :
                    evt.status === 'ERROR' ? 'bg-red-500/10 text-red-400 border border-red-500/20' :
                    'bg-gray-800 text-gray-500'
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
      <aside className="w-85 bg-[#1C1E26] border-l border-gray-800 p-6 flex flex-col justify-between h-screen overflow-y-auto">
        <div className="space-y-6">
          <div>
            <h2 className="font-serif text-[#D4AF37] text-xl font-bold tracking-wide">System Health</h2>
            <p className="text-[10px] text-gray-500 font-mono uppercase mt-0.5">Diagnose core engine metrics</p>
          </div>

          {/* Interactive Inspector View */}
          {selectedNodeDetails ? (
            <div className="bg-[#D4AF37]/5 border border-[#D4AF37]/25 p-4 rounded-2xl space-y-3 relative animate-fade-in">
              <button 
                onClick={() => setSelectedNodeDetails(null)} 
                className="absolute top-2 right-2 text-gray-500 hover:text-white text-xs font-bold"
              >
                ✕
              </button>
              <div>
                <span className="text-[9px] uppercase font-bold tracking-wider text-[#D4AF37] block">Selected Node</span>
                <span className="font-serif text-sm font-bold text-white block mt-0.5">{selectedNodeDetails.nodeId}</span>
              </div>
              <p className="text-[10px] text-gray-400 font-sans leading-relaxed border-t border-gray-800/80 pt-2">
                {selectedNodeDetails.hoverText}
              </p>
              
              <div className="border-t border-gray-800/80 pt-2 space-y-1.5 text-[9px] font-mono">
                <span className="uppercase font-bold tracking-wider text-gray-500 block">Last Active Event</span>
                {selectedNodeDetails.lastEvent ? (
                  <div className="space-y-1 text-gray-300">
                    <div className="flex justify-between">
                      <span>Event Type:</span>
                      <span className="text-[#D4AF37] font-bold">{selectedNodeDetails.lastEvent.type}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Status:</span>
                      <span className={selectedNodeDetails.lastEvent.status === 'SUCCESS' ? 'text-green-400 font-bold' : 'text-red-400 font-bold'}>
                        {selectedNodeDetails.lastEvent.status}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Timestamp:</span>
                      <span className="text-gray-400">{selectedNodeDetails.lastEvent.time}</span>
                    </div>
                    {selectedNodeDetails.lastEvent.payload && (
                      <div className="mt-2 bg-black/45 p-2 rounded border border-gray-800 overflow-x-auto select-all max-h-24 leading-normal">
                        {selectedNodeDetails.lastEvent.payload}
                      </div>
                    )}
                  </div>
                ) : (
                  <span className="text-gray-600 block">No logs recorded this session.</span>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-black/20 border border-gray-800/60 p-4 rounded-2xl text-[10px] text-gray-400 font-sans text-center leading-relaxed">
              💡 <span className="font-bold text-[#D4AF37]">Interactive Map:</span> Click any system node inside the canvas to inspect its diagnostics telemetry and last processed event details instantly.
            </div>
          )}

          <div className="space-y-4">
            {/* Server Online Status */}
            <div className="bg-black/35 p-4 rounded-xl border border-gray-800 space-y-1">
              <span className="text-gray-500 text-[10px] uppercase font-bold tracking-wider">Server Status</span>
              <div className="flex items-center space-x-2">
                <span className={`w-2.5 h-2.5 rounded-full ${isConnected ? 'bg-green-500 animate-ping' : 'bg-red-500'}`}></span>
                <span className="font-bold text-white text-xs">{isConnected ? 'ONLINE' : 'OFFLINE'}</span>
              </div>
            </div>

            {/* AI Provider Latency status */}
            <div className="bg-black/35 p-4 rounded-xl border border-gray-800 space-y-1">
              <span className="text-gray-500 text-[10px] uppercase font-bold tracking-wider">AI provider</span>
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-white">{activeProvider}</span>
                <span className="text-[#D4AF37] font-mono">{averageLatency > 0 ? `${averageLatency}ms` : 'N/A'}</span>
              </div>
              <span className="text-[8px] text-gray-600 block">Avg latency (latest 10 responses)</span>
            </div>

            {/* Database Operation Count */}
            <div className="bg-black/35 p-4 rounded-xl border border-gray-800 space-y-1">
              <span className="text-gray-500 text-[10px] uppercase font-bold tracking-wider">Database Accesses</span>
              <p className="text-2xl font-serif text-white font-bold">{dbOpsCount}</p>
              <span className="text-[8px] text-gray-600 block">PRISMA transaction queries</span>
            </div>

            {/* Active User Sessions */}
            <div className="bg-black/35 p-4 rounded-xl border border-gray-800 space-y-1">
              <span className="text-gray-500 text-[10px] uppercase font-bold tracking-wider">System Requests</span>
              <p className="text-2xl font-serif text-white font-bold">{events.length}</p>
              <span className="text-[8px] text-gray-600 block">Processed this session</span>
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-gray-800 text-[10px] text-gray-600 leading-relaxed font-mono mt-6">
          * WebSocket trace binds to `system_event` event stream broadcasted by the Node server.
        </div>
      </aside>
    </div>
  );
};
