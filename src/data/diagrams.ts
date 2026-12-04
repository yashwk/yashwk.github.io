export interface FlowNode {
  label: string;
  sub?: string;
  tag?: string;
  detail: string;
  href?: string;
  tone?: 'default' | 'accent' | 'emerald';
}

export interface FlowBit {
  bits: string;
  code: string;
  name: string;
  span: number;
  tone: 'slate' | 'accent' | 'emerald';
  detail: string;
}

export interface FlowSegment {
  label: string;
  value: string;
  pct: number;
  tone: 'accent' | 'emerald' | 'slate';
  detail: string;
  href?: string;
}

export type DiagramSpec =
  | {
      kind: 'pipeline';
      title: string;
      badge: string;
      nodes: FlowNode[];
    }
  | {
      kind: 'branched';
      title: string;
      badge: string;
      top: FlowNode[];
      leftLabel: string;
      left: FlowNode;
      rightLabel: string;
      right: FlowNode;
      bottom: FlowNode;
    }
  | {
      kind: 'bitfield';
      title: string;
      badge: string;
      fields: FlowBit[];
    }
  | {
      kind: 'segments';
      title: string;
      badge: string;
      layout: 'bar' | 'stack';
      segments: FlowSegment[];
    };

export const DIAGRAMS: Record<string, DiagramSpec> = {
  'libxtm-pipeline': {
    kind: 'pipeline',
    title: 'libxtm Compression Pipeline',
    badge: '6 STAGES // WORKER POOL',
    nodes: [
      {
        label: 'GeoTIFF Raster (GDAL)',
        sub: 'Streaming 256-row windowed reads',
        tag: 'INPUT',
        detail: 'Ingests float64 elevation grids in streaming windows without full-raster allocation.',
        href: '#2-ingest-inpainting--error-bounded-quantization',
      },
      {
        label: 'Stage 0: Quantization',
        sub: 'In-place Float64 -> IntGrid (|err| <= scale/2)',
        tag: 'S0',
        detail: 'Fixed-point quantization rounds z/scale; default scale 1.0 gives <= 0.5m error.',
        href: '#2-ingest-inpainting--error-bounded-quantization',
      },
      {
        label: 'Stage 1: NoData Inpainting',
        sub: '4-neighbor ring BFS void interpolation',
        tag: 'S1',
        detail: 'Replaces radar-shadow -9999.0 sentinels smoothly in O(N) before residual coding.',
        href: '#2-ingest-inpainting--error-bounded-quantization',
      },
      {
        label: 'Stage 2: Superblock Slicing (512x512)',
        sub: 'Dispatched across parallel_for_superblocks pool',
        tag: 'S2',
        detail: 'Partitions raster into independent 512x512 tiles for multi-core encoding.',
        href: '#3-hierarchical-quadtree-partitioning',
      },
      {
        label: 'Stage 3: Rate-Cost Quadtree',
        sub: 'Recursive 512x512 -> 64x64 adaptive splits',
        tag: 'S3',
        detail: 'Keeps flat plains coarse and subdivides alpine terrain down to 64x64 blocks.',
        href: '#3-hierarchical-quadtree-partitioning',
        tone: 'accent',
      },
      {
        label: 'Stage 4: Predictor Selection (6 Models)',
        sub: 'Left · Gradient · JPEG-LS · GAP · Poly · Least Squares',
        tag: 'S4',
        detail: 'Picks lowest-entropy neighbor predictor per block and encodes residuals delta = z - z_pred.',
        href: '#4-the-6-deterministic-predictors',
      },
      {
        label: 'Stage 5: Entropy & Range Coding -> .xtm',
        sub: 'Adaptive arithmetic bitstream + CRC32 block index',
        tag: 'OUT',
        detail: 'Writes indexed payload chunks enabling direct random-access ROI bounding-box seeks.',
        href: '#6-random-access-region-of-interest-roi-decoding',
        tone: 'emerald',
      },
    ],
  },

  'xtm-container': {
    kind: 'segments',
    title: '.xtm Random-Access Container Layout',
    badge: 'BINARY // INDEXED',
    layout: 'stack',
    segments: [
      {
        label: "Header: Magic 'XTM\\x02'",
        value: 'Metadata',
        pct: 22,
        tone: 'accent',
        detail: 'Fixed header storing Magic bytes, raster dimensions, quantization scale, geotransform, and WKT.',
        href: '#6-random-access-region-of-interest-roi-decoding',
      },
      {
        label: 'Spatial Block Index',
        value: 'O(1) Seek Table',
        pct: 32,
        tone: 'emerald',
        detail: 'Stores [BlockID, BoundingBox(x,y,w,h), FileOffset, CRC32] for instant ROI intersection.',
        href: '#6-random-access-region-of-interest-roi-decoding',
      },
      {
        label: 'Compressed Payload Data Blocks',
        value: '64x64 .. 512x512 Chunks',
        pct: 46,
        tone: 'slate',
        detail: 'Independent range-coded chunks decoded on demand; non-intersecting terrain stays untouched on disk.',
        href: '#6-random-access-region-of-interest-roi-decoding',
      },
    ],
  },

  'mosaic-offload': {
    kind: 'pipeline',
    title: 'Naive Layer Offload Bottleneck',
    badge: '~0.4 TOK/S // MEMORY WALL',
    nodes: [
      {
        label: 'System RAM (DDR5)',
        sub: '~50 GB/s local memory bandwidth',
        tag: 'HOST',
        detail: 'Holds 35 GB model checkpoint waiting to stream per token.',
        href: '#why-naive-offloading-fails',
      },
      {
        label: 'PCIe Gen 4 x8 Bottleneck',
        sub: '~12-14 GB/s effective link · 35 GB/token => ~2.5s latency',
        tag: 'BOTTLENECK',
        detail: 'Streaming every weight over PCIe stalls decode at ~0.4 tok/s regardless of GPU TFLOPS.',
        href: '#why-naive-offloading-fails',
        tone: 'accent',
      },
      {
        label: 'GPU VRAM (GDDR6)',
        sub: '~280 GB/s internal compute bandwidth starved by bus',
        tag: 'DEVICE',
        detail: 'Tensor Cores idle waiting for weights unless hot MoE experts stay pinned in VRAM.',
        href: '#the-sparsity--working-set-insight',
      },
    ],
  },

  'mosaic-blog-arch': {
    kind: 'branched',
    title: 'Mosaic 3-Tier Execution Architecture',
    badge: '35B MOE ON 8 GB VRAM',
    top: [
      {
        label: 'Tier 0: NVMe SSD Backing Store',
        sub: '~35 GB FP8 Shards · ~4.5 GB/s read · ~25 us latency',
        tag: 'NVME',
        detail: '40 per-layer safetensors shards quantized in blockwise FP8 (E4M3) with bf16 scales.',
        href: '#3-shard-catalog--blockwise-fp8-quantization',
      },
      {
        label: 'Tier 1: Linux Kernel Page Cache',
        sub: 'System RAM (~8-14 GB) · mmap() + madvise(MADV_WILLNEED)',
        tag: 'MMAP',
        detail: 'Zero-copy virtual memory mappings fault active pages on demand without Python heap copies.',
        href: '#zero-copy-memory-mapping',
        tone: 'accent',
      },
    ],
    leftLabel: 'Cold Experts (< 3 hits)',
    left: {
      label: 'Tier 1B: C++ AVX2 CPU Engine',
      sub: 'SIMD FMA directly in RAM · Zero PCIe traffic',
      tag: 'CPU',
      detail: 'Evaluates rare cold experts in place on CPU cores while the GPU runs self-attention.',
      href: '#5-handwritten-c-avx2-simd-kernel',
      tone: 'emerald',
    },
    rightLabel: 'Hot Experts (>= 3 hits)',
    right: {
      label: 'Tier 2: GPU VRAM LRU Cache',
      sub: '~3.2 GiB arena on GDDR6 · Tensor Core throughput',
      tag: 'GPU',
      detail: 'Pins recurring working-set experts inside 8 GB VRAM using a lock-free LRU cache.',
      href: '#4-tiered-dynamic-expert-execution',
      tone: 'accent',
    },
    bottom: {
      label: 'Layer Activation Accumulation',
      sub: 'Top-8 weighted expert outputs summed into residual stream',
      tag: 'REDUCE',
      detail: 'Merges CPU AVX2 and GPU VRAM expert partial sums cleanly across each Transformer layer.',
      href: '#4-tiered-dynamic-expert-execution',
    },
  },

  'mosaic-project-arch': {
    kind: 'branched',
    title: 'Mosaic 3-Tier Execution Flow',
    badge: 'ZERO-COPY // HYBRID EXEC',
    top: [
      {
        label: 'NVMe Disk (35 GB Checkpoint)',
        sub: '40 per-layer FP8 E4M3 safetensors shards',
        tag: 'DISK',
        detail: 'Model weights stay disk-backed and fault into memory only when routed.',
        href: '#1-zero-copy-shard-catalog',
      },
      {
        label: 'Kernel Page Cache (RAM: ~8 / 14 GB)',
        sub: 'mmap + madvise(WILLNEED) zero-copy views',
        tag: 'RAM',
        detail: 'OS page cache retains warmed shards without duplicating Python tensors.',
        href: '#1-zero-copy-shard-catalog',
        tone: 'accent',
      },
    ],
    leftLabel: 'Cold Experts (< 3 hits)',
    left: {
      label: 'C++ AVX2 CPU Executor',
      sub: 'Evaluated directly in RAM via SIMD',
      tag: 'AVX2',
      detail: 'Avoids slow PCIe transfers for infrequently visited experts.',
      href: '#3-handwritten-c-simd-executor',
      tone: 'emerald',
    },
    rightLabel: 'Hot Experts (>= 3 hits)',
    right: {
      label: 'GPU VRAM LRU Cache (~3.2 GiB)',
      sub: 'Pinned hot working set in GDDR6',
      tag: 'CUDA',
      detail: 'Serves recurring conversational experts at full GPU memory speed.',
      href: '#2-tiered-expert-execution',
      tone: 'accent',
    },
    bottom: {
      label: 'Layer Activation Accumulation',
      sub: 'Unified top-8 expert reduction per token step',
      tag: 'SUM',
      detail: 'Combines hot GPU and cold CPU expert outputs into layer residual state.',
      href: '#2-tiered-expert-execution',
    },
  },

  'fp8-e4m3': {
    kind: 'bitfield',
    title: 'FP8 (E4M3) Bit Register Layout',
    badge: '8-BIT // 128x128 BF16 SCALE',
    fields: [
      {
        bits: '7',
        code: 'S',
        name: 'Sign (1 bit)',
        span: 1,
        tone: 'emerald',
        detail: 'Bit 7: sign flag (0 = positive, 1 = negative) paired with 128x128 bf16 inverse scale s.',
      },
      {
        bits: '6..3',
        code: 'E E E E',
        name: 'Exponent (4 bits)',
        span: 4,
        tone: 'accent',
        detail: 'Bits 6..3: 4-bit exponent (bias 7) balancing dynamic range across weight matrices.',
      },
      {
        bits: '2..0',
        code: 'M M M',
        name: 'Mantissa (3 bits)',
        span: 3,
        tone: 'slate',
        detail: 'Bits 2..0: 3-bit precision fraction reconstructed via W[i,j] = s * Q[i,j].',
      },
    ],
  },

  'mosaic-hybrid': {
    kind: 'segments',
    title: 'Hybrid Attention Layer Distribution',
    badge: 'O(1) STATE // 32K CONTEXT',
    layout: 'bar',
    segments: [
      {
        label: 'Gated Linear Recurrent Attention (Delta Rule)',
        value: '85% of Layers',
        pct: 85,
        tone: 'accent',
        detail: 'Maintains fixed d x d recurrent state S_t: O(1) memory & O(1) compute regardless of context length.',
        href: '#the-linear-recurrent-delta-rule',
      },
      {
        label: 'Full Multi-Head Self-Attention (Paged KV)',
        value: '15% Anchor Layers',
        pct: 15,
        tone: 'emerald',
        detail: 'Strategic paged-KV anchor layers preserve sharp associative recall over 32,768-token windows.',
        href: '#6-hybrid-attention-recurrent-delta-rule--constant-memory-scaling',
      },
    ],
  },

  'mosaic-vram': {
    kind: 'segments',
    title: 'RTX 4060 8.0 GiB Physical VRAM Partition',
    badge: '~4.2 GiB ACTIVE FOOTPRINT',
    layout: 'bar',
    segments: [
      {
        label: 'GPU Expert LRU Cache',
        value: '3.2 GiB',
        pct: 42,
        tone: 'accent',
        detail: 'Pinned hot MoE expert slices dynamically refreshed via LRU residency tracking.',
        href: '#4-tiered-dynamic-expert-execution',
      },
      {
        label: 'Paged KV Cache & Embeddings',
        value: '0.6 GiB',
        pct: 10,
        tone: 'emerald',
        detail: 'Constant-overhead linear attention states + paged KV anchor blocks for long context.',
        href: '#6-hybrid-attention-recurrent-delta-rule--constant-memory-scaling',
      },
      {
        label: 'Free Headroom (Compositor & OS)',
        value: '3.8 GiB Free',
        pct: 48,
        tone: 'slate',
        detail: 'Leaves nearly half of 8 GB physical VRAM untouched so desktop apps never OOM.',
        href: '#7-real-world-benchmarks--performance-metrics',
      },
    ],
  },
};
