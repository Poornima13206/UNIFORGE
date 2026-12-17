/**
 * Repeatable Phase 5 Quiz Question Bank Seed (OS, DBMS, CN, OOP, Aptitude).
 */
const path = require('node:path');

function loadDep(name) {
  try {
    return require(name);
  } catch {
    return require(path.resolve(__dirname, '../../backend/node_modules', name));
  }
}

loadDep('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { Pool } = loadDep('pg');

const STARTER_QUESTIONS = [
  {
    subject: 'OS',
    topic: 'Processes & Scheduling',
    question: 'Which scheduling algorithm can suffer from the convoy effect?',
    options: ['Round Robin', 'First-Come, First-Served (FCFS)', 'Shortest Remaining Time First', 'Multilevel Feedback Queue'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'In FCFS, short CPU bursts wait behind a long CPU-bound process.',
  },
  {
    subject: 'OS',
    topic: 'Deadlocks',
    question: 'Which condition is NOT one of the four Coffman conditions for deadlock?',
    options: ['Mutual Exclusion', 'Hold and Wait', 'Preemption', 'Circular Wait'],
    correctIndex: 2,
    difficulty: 'easy',
    explanation: 'Deadlock requires No Preemption, not Preemption.',
  },
  {
    subject: 'OS',
    topic: 'Virtual Memory',
    question: 'Belady’s anomaly can occur in which page replacement algorithm?',
    options: ['LRU', 'Optimal', 'FIFO', 'LFU'],
    correctIndex: 2,
    difficulty: 'medium',
    explanation: 'FIFO is not a stack algorithm and can yield more page faults with more frames.',
  },
  {
    subject: 'OS',
    topic: 'Synchronization',
    question: 'A binary semaphore initialized to 1 is primarily used to enforce what?',
    options: ['Deadlock detection', 'Mutual exclusion', 'Paging', 'Spooling'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'A mutex / binary semaphore initialized to 1 protects a critical section.',
  },
  {
    subject: 'DBMS',
    topic: 'Normalization',
    question: 'A relation is in BCNF if for every non-trivial functional dependency X -> Y, X is what?',
    options: ['A foreign key', 'A superkey', 'A prime attribute', 'A composite key'],
    correctIndex: 1,
    difficulty: 'medium',
    explanation: 'BCNF requires the determinant of every non-trivial FD to be a superkey.',
  },
  {
    subject: 'DBMS',
    topic: 'Transactions',
    question: 'Which ACID property ensures that partial effects of a failed transaction are never visible?',
    options: ['Atomicity', 'Consistency', 'Isolation', 'Durability'],
    correctIndex: 0,
    difficulty: 'easy',
    explanation: 'Atomicity guarantees all-or-nothing execution of a transaction.',
  },
  {
    subject: 'DBMS',
    topic: 'Indexing',
    question: 'Why are B+ trees preferred over B-trees for database indexes?',
    options: ['B+ trees store data only in root nodes', 'Leaf nodes are linked and internal nodes hold more keys', 'B+ trees require no balancing', 'B+ trees do not support range queries'],
    correctIndex: 1,
    difficulty: 'medium',
    explanation: 'Linked leaf nodes speed up range scans and higher fanout reduces disk I/O.',
  },
  {
    subject: 'DBMS',
    topic: 'SQL',
    question: 'Which SQL clause filters groups created by GROUP BY?',
    options: ['WHERE', 'HAVING', 'DISTINCT', 'ORDER BY'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'WHERE filters rows before grouping; HAVING filters aggregated groups.',
  },
  {
    subject: 'CN',
    topic: 'Transport Layer',
    question: 'Which TCP mechanism prevents a fast sender from overwhelming a slow receiver?',
    options: ['ARP', 'Flow control via sliding window', 'DNS caching', 'ICMP redirect'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'TCP receiver-advertised window (rwnd) implements flow control.',
  },
  {
    subject: 'CN',
    topic: 'Network Layer',
    question: 'What does CIDR notation 192.168.1.0/26 indicate about host bits?',
    options: ['6 host bits (62 usable hosts)', '8 host bits', '26 host bits', '4 host bits'],
    correctIndex: 0,
    difficulty: 'medium',
    explanation: '32 - 26 = 6 host bits, giving 2^6 - 2 = 62 usable host addresses.',
  },
  {
    subject: 'CN',
    topic: 'Application Layer',
    question: 'Which protocol translates domain names into IP addresses?',
    options: ['DHCP', 'DNS', 'SMTP', 'SNMP'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'DNS resolves human-readable hostnames to IP addresses.',
  },
  {
    subject: 'CN',
    topic: 'HTTP & TLS',
    question: 'Which HTTP status code indicates an unauthenticated request?',
    options: ['401', '403', '404', '422'],
    correctIndex: 0,
    difficulty: 'easy',
    explanation: '401 Unauthorized indicates missing or invalid authentication credentials.',
  },
  {
    subject: 'OOP',
    topic: 'Polymorphism',
    question: 'Runtime polymorphism in C++/Java is achieved through what?',
    options: ['Function overloading', 'Virtual method overriding', 'Operator overloading', 'Static methods'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'Dynamic dispatch resolves overridden virtual methods at runtime.',
  },
  {
    subject: 'OOP',
    topic: 'SOLID Principles',
    question: 'What does the "L" in SOLID stand for?',
    options: ['Lazy Initialization', 'Liskov Substitution Principle', 'Linear Inheritance', 'Lock-free Design'],
    correctIndex: 1,
    difficulty: 'medium',
    explanation: 'Subtypes must be substitutable for their base types without breaking correctness.',
  },
  {
    subject: 'OOP',
    topic: 'Encapsulation',
    question: 'Which OOP concept bundles state and behavior while restricting direct access to internal state?',
    options: ['Encapsulation', 'Multiple Inheritance', 'Coercion', 'Reflection'],
    correctIndex: 0,
    difficulty: 'easy',
    explanation: 'Encapsulation hides internal representation behind controlled interfaces.',
  },
  {
    subject: 'OOP',
    topic: 'Design Patterns',
    question: 'Which creational pattern ensures a class has only one instance and provides a global access point?',
    options: ['Observer', 'Strategy', 'Singleton', 'Decorator'],
    correctIndex: 2,
    difficulty: 'easy',
    explanation: 'Singleton restricts instantiation to one shared instance.',
  },
  {
    subject: 'aptitude',
    topic: 'Quantitative',
    question: 'If a train 150 m long passes a pole in 15 seconds, what is its speed in km/h?',
    options: ['30 km/h', '36 km/h', '45 km/h', '54 km/h'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: '150 / 15 = 10 m/s = 10 * 18/5 = 36 km/h.',
  },
  {
    subject: 'aptitude',
    topic: 'Probability',
    question: 'Two fair dice are thrown. What is the probability that the sum is 7?',
    options: ['1/12', '1/6', '1/9', '5/36'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: '6 out of 36 outcomes sum to 7 -> 6/36 = 1/6.',
  },
  {
    subject: 'aptitude',
    topic: 'Percentages',
    question: 'A price increases by 25% and then decreases by 20%. What is the net percentage change?',
    options: ['+5%', '0% (no change)', '-5%', '+2%'],
    correctIndex: 1,
    difficulty: 'medium',
    explanation: '1.25 * 0.80 = 1.00, resulting in 0% net change.',
  },
  {
    subject: 'aptitude',
    topic: 'Work & Time',
    question: 'A can finish a job in 12 days and B in 6 days. Working together, how many days will they take?',
    options: ['3 days', '4 days', '5 days', '6 days'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'Combined rate = 1/12 + 1/6 = 3/12 = 1/4 job/day -> 4 days.',
  },
  {
    subject: 'Java',
    topic: 'JVM & Memory',
    question: 'Which Java memory area stores class metadata, method bytecode, and static variables?',
    options: ['Stack Memory', 'Metaspace / Method Area', 'Program Counter Register', 'Native Method Stack'],
    correctIndex: 1,
    difficulty: 'medium',
    explanation: 'Metaspace (Method Area) holds loaded class structures, bytecode, and runtime constants.',
  },
  {
    subject: 'Java',
    topic: 'Collections',
    question: 'Which Java collection guarantees unique elements in sorted natural order?',
    options: ['HashSet', 'LinkedHashSet', 'TreeSet', 'ArrayDeque'],
    correctIndex: 2,
    difficulty: 'easy',
    explanation: 'TreeSet uses a Red-Black tree (NavigableSet) to keep elements sorted and unique.',
  },
  {
    subject: 'Java',
    topic: 'Concurrency',
    question: 'What does the volatile keyword guarantee for a shared variable in Java?',
    options: ['Atomic compound increment', 'Visibility across threads via main memory', 'Mutual exclusion lock', 'Thread-local isolation'],
    correctIndex: 1,
    difficulty: 'medium',
    explanation: 'volatile ensures reads/writes go directly to main memory and prevents instruction reordering.',
  },
  {
    subject: 'Java',
    topic: 'Streams & Lambdas',
    question: 'Which Java functional interface takes one argument and returns a boolean?',
    options: ['Function<T, R>', 'Consumer<T>', 'Predicate<T>', 'Supplier<T>'],
    correctIndex: 2,
    difficulty: 'easy',
    explanation: 'Predicate<T> defines test(T t) returning boolean.',
  },
  {
    subject: 'Python',
    topic: 'Data Structures',
    question: 'What is the average time complexity of membership testing (x in s) on a Python set?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    correctIndex: 0,
    difficulty: 'easy',
    explanation: 'Python sets are hash tables with O(1) average lookup.',
  },
  {
    subject: 'Python',
    topic: 'Memory & Mutability',
    question: 'Which of the following Python built-in types is immutable?',
    options: ['list', 'dict', 'set', 'tuple'],
    correctIndex: 3,
    difficulty: 'easy',
    explanation: 'Tuples cannot be modified in place after creation.',
  },
  {
    subject: 'Python',
    topic: 'Generators',
    question: 'What keyword turns a Python function into a lazy generator?',
    options: ['return', 'yield', 'async', 'lambda'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'Using yield suspends execution state and yields items lazily one by one.',
  },
  {
    subject: 'Python',
    topic: 'Concurrency',
    question: 'In CPython, why do CPU-bound Python threads not speed up across multiple cores?',
    options: ['No OS threads exist', 'Global Interpreter Lock (GIL)', 'Stack overflow limit', 'Garbage collector disables threads'],
    correctIndex: 1,
    difficulty: 'medium',
    explanation: 'The GIL allows only one thread to execute Python bytecode at a time per process.',
  },
  {
    subject: 'DSA',
    topic: 'Sorting & Searching',
    question: 'What is the worst-case time complexity of Binary Search on a sorted array of size n?',
    options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'Binary search halves the search interval every comparison.',
  },
  {
    subject: 'DSA',
    topic: 'Graphs',
    question: 'Which algorithm finds shortest paths in a graph with non-negative edge weights?',
    options: ['Kruskal', 'Dijkstra', 'Prim', 'Tarjan'],
    correctIndex: 1,
    difficulty: 'medium',
    explanation: 'Dijkstra uses a min-priority queue to greedily relax non-negative edges.',
  },
  {
    subject: 'DSA',
    topic: 'Dynamic Programming',
    question: 'Which two properties justify solving a problem with Dynamic Programming?',
    options: ['Sorting and Hashing', 'Optimal Substructure and Overlapping Subproblems', 'Greedy Choice and Backtracking', 'Divide and Conquer only'],
    correctIndex: 1,
    difficulty: 'easy',
    explanation: 'DP caches overlapping subproblems built from optimal substructures.',
  },
  {
    subject: 'DSA',
    topic: 'Trees',
    question: 'Which traversal of a Binary Search Tree yields keys in ascending sorted order?',
    options: ['Preorder', 'Postorder', 'Inorder', 'Level-order'],
    correctIndex: 2,
    difficulty: 'easy',
    explanation: 'Inorder traversal visits Left -> Root -> Right, producing sorted order in a BST.',
  },
];

async function seedQuizzes() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required');
  const pool = new Pool({ connectionString: databaseUrl });

  try {
    await pool.query('BEGIN');
    for (const q of STARTER_QUESTIONS) {
      const exists = await pool.query(
        `SELECT id FROM quiz_questions WHERE subject = $1 AND question_text = $2`,
        [q.subject, q.question],
      );
      if (exists.rows.length === 0) {
        await pool.query(
          `INSERT INTO quiz_questions (subject, topic, question_text, options, correct_index, difficulty, explanation)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [q.subject, q.topic, q.question, JSON.stringify(q.options), q.correctIndex, q.difficulty, q.explanation],
        );
      }
    }
    await pool.query('COMMIT');
    console.log(`Seeded ${STARTER_QUESTIONS.length} starter quiz questions.`);
  } catch (err) {
    await pool.query('ROLLBACK');
    throw err;
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  seedQuizzes().catch((err) => {
    console.error('Quiz seed failed:', err);
    process.exit(1);
  });
}

module.exports = { seedQuizzes };
