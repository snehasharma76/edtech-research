// Single source of truth for the reading list. Edit here; the tracker and tests read it.
// ph = phase, opt = optional, est = page count is an estimate, f = notes file name in notes/papers/.
const PAPERS=[
  {id:"bloom",ph:1,t:"The 2 Sigma Problem",a:"Bloom, 1984",p:13,est:false,u:"https://web.mit.edu/5.95/readings/bloom-two-sigma.pdf",w:"Why one-to-one tutoring is the target to beat.",f:"01-bloom-2-sigma-problem"},
  {id:"kestin",ph:1,t:"AI Tutoring Outperforms In-Class Active Learning",a:"Kestin et al., Scientific Reports 2025",p:12,est:true,u:"https://pmc.ncbi.nlm.nih.gov/articles/PMC12179260/",w:"What a well-designed tutor looks like.",f:"02-kestin-ai-tutoring-vs-active-learning"},
  {id:"bastani",ph:1,t:"Generative AI Without Guardrails Can Harm Learning",a:"Bastani et al., PNAS 2025",p:68,est:false,u:"https://papers.ssrn.com/abstract=4895486",w:"The warning: plain chatbots raised practice scores and hurt exam scores.",f:"03-bastani-ai-without-guardrails"},
  {id:"copilot",ph:1,t:"Tutor CoPilot",a:"Wang et al., 2024",p:25,est:true,u:"https://arxiv.org/abs/2410.03017",w:"AI that coaches human tutors in real time.",f:"04-tutor-copilot"},
  {id:"oecd",ph:1,t:"OECD Digital Education Outlook 2026",a:"OECD, 2026",p:40,est:true,u:"https://www.oecd.org/en/publications/oecd-digital-education-outlook-2026_062a7394-en.html",w:"The expert view. Read the key chapters, not the whole report.",f:"05-oecd-digital-education-outlook-2026"},
  {id:"learnlm",ph:2,t:"Towards Responsible Development of Generative AI for Education",a:"Jurenka et al., Google, 2024",p:40,est:true,u:"https://arxiv.org/abs/2407.12687",w:"How LearnLM was built and benchmarked. The full paper is far longer, so read the main sections.",f:"06-learnlm-responsible-genai-education"},
  {id:"pedrl",ph:2,t:"From Problem-Solving to Teaching Problem-Solving",a:"Dinucu-Jianu et al., EMNLP 2025",p:30,est:true,u:"https://arxiv.org/abs/2505.15607",w:"Train a tutor to guide, not give the answer away.",f:"07-pedagogical-rl"},
  {id:"mathbench",ph:2,t:"MathTutorBench",a:"Macina et al., 2025",p:30,est:true,u:"https://arxiv.org/abs/2502.18940",w:"A benchmark for teaching ability, not just solving ability.",f:"08-mathtutorbench"},
  {id:"mrbench",ph:2,t:"Unifying AI Tutor Evaluation (MRBench)",a:"Maurya et al., 2024",p:25,est:true,u:"https://arxiv.org/abs/2412.09416",w:"Eight teaching dimensions you can reuse as a rubric.",f:"09-mrbench-tutor-evaluation"},
  {id:"eedi1",ph:2,t:"AI Tutoring Can Safely and Effectively Support Students",a:"LearnLM Team and Eedi, Dec 2025",p:50,est:true,u:"https://arxiv.org/abs/2512.23633",w:"A supervised classroom trial in five UK schools.",f:"10-learnlm-eedi-exploratory-rct"},
  {id:"eedi2",ph:2,t:"Measuring the Impact of AI Tutoring (expanded RCT)",a:"LearnLM Team and Eedi, Oct 2026",p:60,est:true,u:"https://services.google.com/fh/files/misc/learnlm_oct26.pdf",w:"The larger follow-up with standardised test outcomes.",f:"11-learnlm-eedi-expanded-rct"},
  {id:"dkt",ph:3,t:"Deep Knowledge Tracing",a:"Piech et al., 2015",p:9,est:true,u:"https://arxiv.org/abs/1506.05908",w:"Model what each student knows over time.",f:"12-deep-knowledge-tracing"},
  {id:"react",ph:3,t:"ReAct",a:"Yao et al., 2022",p:20,est:true,u:"https://arxiv.org/abs/2210.03629",w:"The think, act, observe loop behind most agents.",f:"13-react"},
  {id:"genagents",ph:3,t:"Generative Agents",a:"Park et al., 2023",p:22,est:true,u:"https://arxiv.org/abs/2304.03442",w:"Memory and reflection for a tutor that remembers each learner.",f:"14-generative-agents"},
  {id:"judge",ph:3,t:"Judging LLM-as-a-Judge",a:"Zheng et al., 2023",p:25,est:true,u:"https://arxiv.org/abs/2306.05685",w:"Grade tutor answers at scale, and know where grading breaks.",f:"15-llm-as-a-judge"},
  {id:"unesco",ph:4,opt:true,t:"Guidance for Generative AI in Education and Research",a:"UNESCO, 2023",p:48,est:true,u:"https://doi.org/10.54675/EWZM9535",w:"Policy view on privacy, age limits and validating tools.",f:"16-unesco-genai-guidance"},
  {id:"kmp",ph:4,opt:true,t:"KMP-Bench",a:"2026",p:20,est:true,u:"https://arxiv.org/abs/2603.02775",w:"A K-8 math benchmark for tutoring skill.",f:"17-kmp-bench"},
  {id:"rag",ph:4,opt:true,t:"Retrieval-Augmented Generation",a:"Lewis et al., 2020",p:19,est:true,u:"https://arxiv.org/abs/2005.11401",w:"Ground answers in your own course content.",f:"18-rag"},
  {id:"memgpt",ph:4,opt:true,t:"MemGPT",a:"Packer et al., 2023",p:13,est:true,u:"https://arxiv.org/abs/2310.08560",w:"Long-term memory for assistants.",f:"19-memgpt"}
];
const PHASES={
  1:["Evidence","What helps learning and what hurts it"],
  2:["Design and measure","How to build a tutor and test it before release"],
  3:["Build the agent","Knowledge model, agent loop, memory, evaluation"],
  4:["Optional extras","Read after the main sequence"]
};
const DEFAULTS={startDate:'2026-12-19',minPages:10,plannedPace:20,includeOptional:false,readTime:'08:00'};
const RESOURCES=[
  {t:"Stanford SCALE research repository",u:"https://scale.stanford.edu/ai/repository",w:"Searchable database of research on generative AI in education, from the SCALE Initiative at Stanford. Filter by use, such as tutoring or assessment, to find the next paper."},
  {t:"Google LearnLM",u:"https://cloud.google.com/solutions/learnlm",w:"Google's learning-tuned models, trial results and technical reports."},
  {t:"Eedi",u:"https://www.eedi.com/",w:"The maths platform where the LearnLM classroom trials ran."},
  {t:"PedagogicalRL code",u:"https://github.com/eth-lre/PedagogicalRL",w:"Code for \"From Problem-Solving to Teaching Problem-Solving\"."},
  {t:"MRBench code and data",u:"https://github.com/kaushal0494/UnifyingAITutorEvaluation",w:"Benchmark data and code for the AI tutor evaluation taxonomy."}
];

// Short names used on buttons and in the weekly review.
const SHORT={bloom:'Bloom',kestin:'Kestin',bastani:'Bastani',copilot:'Tutor CoPilot',oecd:'OECD Outlook',learnlm:'LearnLM paper',pedrl:'Pedagogical RL',mathbench:'MathTutorBench',mrbench:'MRBench',eedi1:'Eedi trial 1',eedi2:'Eedi trial 2',dkt:'Knowledge tracing',react:'ReAct',genagents:'Generative Agents',judge:'LLM-as-judge',unesco:'UNESCO',kmp:'KMP-Bench',rag:'RAG',memgpt:'MemGPT'};

// Focused read: for long papers, a smaller page count and the parts to read. p is an estimate, so correct it if needed.
const FOCUS={
  bastani:{p:25,t:'Read the abstract, introduction, experiment design, results and discussion. Skim the rest and skip the appendix.'},
  pedrl:{p:15,t:'Read the abstract, introduction, the training method and the main results. Skip the appendix.'},
  mathbench:{p:15,t:'Read the abstract, introduction, what the benchmark tests, the main results and the discussion. Skip the appendix.'},
  eedi1:{p:25,t:'Read the abstract, introduction, study design, main results and discussion. Skip the appendix.'},
  eedi2:{p:30,t:'Read the abstract, introduction, study design, the results on standardised tests and the discussion. Skip the appendix.'},
  unesco:{p:20,t:'Read the short summary, then the parts on what providers must do and on how institutions should validate tools.'}
};

// One build task at the end of each phase.
const BUILDS={
  1:'Write down three design rules for your tutor that follow from the evidence. Example: guide the student, never hand over the answer.',
  2:'Score 20 real replies from your tutor with the MRBench rubric. Note the two weakest dimensions.',
  3:'Add one agent loop with memory to your prototype, and log what it remembers about a learner after three sessions.'
};

// Questions for a recall check.
const REVIEW_PROMPTS=['What was the main claim, in one sentence?','What evidence supported it?','What did you decide to change, and have you started?'];

if(typeof module!=='undefined')module.exports={PAPERS,PHASES,DEFAULTS,RESOURCES,SHORT,FOCUS,BUILDS,REVIEW_PROMPTS};
