import type { VocabCategory } from '../types.ts';

/** 阅读理解单题 */
export interface ReadingQuestion {
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
}

/** 一篇内置技术短文 */
export interface ReadingPassage {
  id: string;
  title: string;
  category: VocabCategory;
  source: string;
  body: string;
  translation: string;
  glossary: string[];
  questions: ReadingQuestion[];
}

/**
 * v4 内置阅读短文库
 * 覆盖八大分类，风格接近 README、MDN 说明、PR 描述、排错指南和 API 文档
 */
export const READING_PASSAGES: ReadingPassage[] = [
  {
    id: 'read-hc-box',
    title: 'README: Understanding the CSS Box Model',
    category: 'html-css',
    source: 'Project README note',
    body: 'Every HTML element is a rectangular box. The content sits in the middle. Padding is the space between the content and the border. Border is the line around the padding. Margin is the outer space that separates this box from other elements. If you set box-sizing to border-box, the width includes padding and border, so layout is easier to predict. Beginners often forget margin collapse between vertical blocks, which makes the gap look smaller than expected.',
    translation: '每个 HTML 元素都是一个矩形盒子。内容在中间。padding 是内容与边框之间的空间。border 是围绕 padding 的线。margin 是把这个盒子和其他元素隔开的外部空间。如果把 box-sizing 设为 border-box，宽度会包含 padding 和 border，布局更容易预测。初学者常常忘记纵向块之间的 margin 会折叠，导致间距看起来比预期更小。',
    glossary: ['padding', 'border', 'margin', 'content', 'layout'],
    questions: [
      {
        prompt: 'What does padding describe?',
        options: ['The outer gap between boxes', 'The space between content and border', 'The text color', 'The page title'],
        answer: 1,
        explanation: '短文写明 padding 是 content 和 border 之间的空间。',
      },
      {
        prompt: 'Why is border-box useful?',
        options: ['It removes all margins', 'Width includes padding and border', 'It changes the font', 'It disables flex'],
        answer: 1,
        explanation: 'border-box 让 width 包含 padding 和 border，布局更可预测。',
      },
      {
        prompt: 'What can make a vertical gap look smaller?',
        options: ['Margin collapse', 'A missing title', 'Using HTTPS', 'A Python list'],
        answer: 0,
        explanation: '纵向块之间的 margin collapse 会让间距变小。',
      },
    ],
  },
  {
    id: 'read-hc-flex',
    title: 'MDN-style note: Build a simple flex toolbar',
    category: 'html-css',
    source: 'MDN-style explanation',
    body: 'A toolbar often uses display flex. The parent becomes a flex container, and the children become flex items. Use justify-content to place items on the main axis, and align-items to place them on the cross axis. Gap adds space between items without extra margin on the last child. If the screen is narrow, flex-wrap lets items move to the next line instead of overflowing the viewport.',
    translation: '工具栏经常使用 display flex。父元素成为 flex 容器，子元素成为 flex 项目。用 justify-content 在主轴上放置项目，用 align-items 在交叉轴上放置它们。gap 在项目之间增加空隙，而不必给最后一个子元素额外 margin。如果屏幕很窄，flex-wrap 让项目换到下一行，而不是溢出视口。',
    glossary: ['flex', 'container', 'items', 'gap', 'viewport'],
    questions: [
      {
        prompt: 'What does the parent become after display flex?',
        options: ['A database table', 'A flex container', 'A Git branch', 'A Python module'],
        answer: 1,
        explanation: '父元素会变成 flex container。',
      },
      {
        prompt: 'Which property adds space between flex items?',
        options: ['gap', 'commit', 'token', 'schema'],
        answer: 0,
        explanation: 'gap 用来在 flex 项目之间留空。',
      },
      {
        prompt: 'What should you use on a narrow screen?',
        options: ['flex-wrap', 'DROP TABLE', 'sudo reboot', 'hard coding only'],
        answer: 0,
        explanation: '窄屏时 flex-wrap 可以换行，避免溢出。',
      },
    ],
  },
  {
    id: 'read-js-async',
    title: 'MDN-style note: Promise and async functions',
    category: 'javascript',
    source: 'MDN-style explanation',
    body: 'A Promise represents a future result. It can be pending, fulfilled, or rejected. The then method handles success, and catch handles failure. An async function always returns a Promise. Inside it, await pauses until the Promise settles, so the code reads like synchronous steps. If you forget await, you may print a Promise object instead of the real data. Always handle rejection, or the console will show an unhandled error.',
    translation: 'Promise 表示一个未来的结果。它可以是 pending、fulfilled 或 rejected。then 方法处理成功，catch 处理失败。async 函数总是返回一个 Promise。在函数内部，await 会暂停直到 Promise 落定，因此代码读起来像同步步骤。如果忘记 await，你可能打印出 Promise 对象而不是真正的数据。一定要处理 rejection，否则控制台会显示未处理的错误。',
    glossary: ['promise', 'async', 'await', 'catch', 'console'],
    questions: [
      {
        prompt: 'What does an async function always return?',
        options: ['A CSS file', 'A Promise', 'A Git tag', 'A SQL table'],
        answer: 1,
        explanation: 'async 函数总是返回 Promise。',
      },
      {
        prompt: 'What happens if you forget await?',
        options: ['You may get a Promise instead of data', 'The browser deletes cookies', 'Python stops working', 'The margin becomes zero'],
        answer: 0,
        explanation: '忘记 await 时拿到的可能是 Promise 对象。',
      },
      {
        prompt: 'Which method handles Promise failure?',
        options: ['catch', 'padding', 'clone', 'SELECT'],
        answer: 0,
        explanation: 'catch 用来处理失败。',
      },
    ],
  },
  {
    id: 'read-js-array',
    title: 'API note: filter and map in a word list',
    category: 'javascript',
    source: 'API documentation',
    body: 'The filter method creates a new array with items that pass a test. It does not change the original array. The map method creates a new array by transforming every item. A common pattern is to filter the wrong words first, then map them to a short label. Remember that map always keeps the same length, while filter may return fewer items. If the callback returns a false value, filter drops that item.',
    translation: 'filter 方法会创建一个新数组，里面是通过测试的元素。它不会改变原数组。map 方法通过转换每一个元素来创建新数组。常见写法是先 filter 出错词，再 map 成简短标签。记住 map 总会保持相同长度，而 filter 可能返回更少的元素。如果回调返回假值，filter 会丢掉那个元素。',
    glossary: ['filter', 'array', 'callback', 'length'],
    questions: [
      {
        prompt: 'Does filter change the original array?',
        options: ['Yes, always', 'No, it creates a new array', 'Only on Sunday', 'Only in Python'],
        answer: 1,
        explanation: 'filter 创建新数组，不改原数组。',
      },
      {
        prompt: 'Which method keeps the same length?',
        options: ['map', 'filter', 'DROP', 'rebase'],
        answer: 0,
        explanation: 'map 保持相同长度。',
      },
      {
        prompt: 'When does filter drop an item?',
        options: ['When the callback returns a false value', 'When the page is dark', 'When DNS fails', 'When margin is 16px'],
        answer: 0,
        explanation: '回调返回假值时，filter 会丢掉该元素。',
      },
    ],
  },
  {
    id: 'read-git-pr',
    title: 'Pull request: Add a safer deploy script',
    category: 'git-terminal',
    source: 'Pull request description',
    body: 'This branch adds a deploy script for GitHub Pages. First we run validate to check the vocabulary. Then we build the static files. The commit message explains why the change is needed. Please review the diff before you merge. If the workflow fails, read the log and fix the error on this branch. Do not force push to main. After merge, the site should update automatically.',
    translation: '这个分支为 GitHub Pages 增加了部署脚本。我们先运行 validate 检查词库，然后构建静态文件。commit 说明解释了为什么需要这次改动。合并前请先 review diff。如果 workflow 失败，请阅读日志并在这个分支上修复错误。不要对 main 强制推送。合并后，网站应自动更新。',
    glossary: ['branch', 'commit', 'merge', 'diff', 'workflow'],
    questions: [
      {
        prompt: 'What should run before the build?',
        options: ['validate', 'DROP DATABASE', 'format the disk', 'delete main'],
        answer: 0,
        explanation: '部署前先运行 validate。',
      },
      {
        prompt: 'What should you review before merge?',
        options: ['The diff', 'A random meme', 'The CPU fan', 'A CSS reset only'],
        answer: 0,
        explanation: '合并前应 review diff。',
      },
      {
        prompt: 'What should you avoid on main?',
        options: ['Force push', 'Reading the log', 'Writing a commit', 'Running validate'],
        answer: 0,
        explanation: '不要对 main 强制推送。',
      },
    ],
  },
  {
    id: 'read-git-cli',
    title: 'Terminal guide: install, test, and preview',
    category: 'git-terminal',
    source: 'Troubleshooting guide',
    body: 'Open the terminal in the project folder. Run npm install to download dependencies into node_modules. Then run npm test or npm run build. If a command is not found, check PATH and confirm Node is installed. Use pwd to print the current directory, and ls to list files. When the preview server starts, open the local URL in the browser. Stop the server with Ctrl+C before you close the terminal.',
    translation: '在项目文件夹中打开终端。运行 npm install，把依赖下载到 node_modules。然后运行 npm test 或 npm run build。如果提示找不到命令，检查 PATH 并确认已安装 Node。用 pwd 打印当前目录，用 ls 列出文件。预览服务器启动后，在浏览器中打开本地 URL。关闭终端前用 Ctrl+C 停止服务器。',
    glossary: ['terminal', 'install', 'directory', 'preview', 'browser'],
    questions: [
      {
        prompt: 'Where do dependencies go after npm install?',
        options: ['node_modules', 'The recycle bin', 'A SQL view', 'The GPU'],
        answer: 0,
        explanation: '依赖会下载到 node_modules。',
      },
      {
        prompt: 'Which command prints the current directory?',
        options: ['pwd', 'margin', 'tensor', 'JOIN'],
        answer: 0,
        explanation: 'pwd 打印当前目录。',
      },
      {
        prompt: 'How do you stop the preview server?',
        options: ['Ctrl+C', 'Unplug the monitor', 'Delete package.json', 'Close DNS'],
        answer: 0,
        explanation: '用 Ctrl+C 停止预览服务器。',
      },
    ],
  },
  {
    id: 'read-err-undefined',
    title: 'Debug guide: Cannot read properties of undefined',
    category: 'errors',
    source: 'Error troubleshooting guide',
    body: 'This TypeError often means you tried to read a property from undefined. For example, user.profile.name fails when user.profile is missing. First read the stack trace and find the file and line. Then log the value before that line. Add a guard, such as optional chaining, or return early if the object is null. After the fix, reload the page and confirm the console is clean.',
    translation: '这个 TypeError 通常表示你试图从 undefined 读取属性。例如，当 user.profile 缺失时，user.profile.name 会失败。先阅读 stack trace，找到文件和行号。然后在那一行之前打印该值。加上防护，例如可选链，或者在对象为 null 时提前返回。修复后重新加载页面，确认控制台已经干净。',
    glossary: ['undefined', 'property', 'console', 'error', 'null'],
    questions: [
      {
        prompt: 'What does this TypeError often mean?',
        options: ['You read a property from undefined', 'The CSS file is too long', 'Git needs a rebase', 'The font is missing'],
        answer: 0,
        explanation: '通常是从 undefined 读取了属性。',
      },
      {
        prompt: 'What should you read first?',
        options: ['The stack trace', 'A novel', 'The weather', 'A random port'],
        answer: 0,
        explanation: '先读 stack trace 定位文件和行号。',
      },
      {
        prompt: 'What can prevent the crash?',
        options: ['A guard or optional chaining', 'Deleting the browser', 'Turning off HTTPS', 'Ignoring the console'],
        answer: 0,
        explanation: '可以用防护或可选链避免崩溃。',
      },
    ],
  },
  {
    id: 'read-err-cors',
    title: 'Debug guide: blocked by CORS policy',
    category: 'errors',
    source: 'Error troubleshooting guide',
    body: 'A CORS error means the browser blocked a cross origin response. The frontend origin and the API origin are different, so the server must send Access-Control-Allow-Origin. This check happens in the browser, not in curl. During local development, a proxy can forward the request and avoid the browser check. Do not disable security for production. Fix the response headers on the server instead.',
    translation: 'CORS 错误表示浏览器拦截了跨源响应。前端 origin 和 API origin 不同，因此服务器必须发送 Access-Control-Allow-Origin。这项检查发生在浏览器里，而不是 curl。本地开发时，代理可以转发请求并避开浏览器检查。不要为了生产环境关闭安全设置。应该在服务器上修正响应头。',
    glossary: ['cors', 'origin', 'browser', 'proxy', 'header'],
    questions: [
      {
        prompt: 'Where does the CORS check happen?',
        options: ['In the browser', 'Inside the CPU fan', 'In a CSS file', 'In the Git index'],
        answer: 0,
        explanation: 'CORS 检查发生在浏览器中。',
      },
      {
        prompt: 'What header must the server send?',
        options: ['Access-Control-Allow-Origin', 'font-weight', 'user-select', 'background'],
        answer: 0,
        explanation: '服务器需要发送 Access-Control-Allow-Origin。',
      },
      {
        prompt: 'What is a safe local workaround?',
        options: ['Use a proxy', 'Disable all security forever', 'Delete the API', 'Turn off the monitor'],
        answer: 0,
        explanation: '本地开发可以用代理转发请求。',
      },
    ],
  },
  {
    id: 'read-py-list',
    title: 'Python note: list comprehension for clean data',
    category: 'python',
    source: 'MDN-style explanation',
    body: 'A list comprehension builds a new list in one readable line. You write the expression first, then the for clause, and optionally an if filter. For example, you can keep only words longer than three letters. This style is common in Python scripts that clean data. If the logic becomes hard to read, use a normal for loop instead. Readability is more important than a short line.',
    translation: '列表推导式可以用一行易读的代码生成新列表。先写表达式，再写 for 子句，还可以加上 if 过滤。例如，你可以只保留长度超过三个字母的单词。这种写法在清洗数据的 Python 脚本里很常见。如果逻辑变得难读，就改用普通 for 循环。可读性比一行很短更重要。',
    glossary: ['python', 'list', 'filter', 'loop'],
    questions: [
      {
        prompt: 'What does a list comprehension build?',
        options: ['A new list', 'A Docker image', 'A TLS certificate', 'A Git tag'],
        answer: 0,
        explanation: '列表推导式生成新列表。',
      },
      {
        prompt: 'What can you add to keep only some items?',
        options: ['An if filter', 'A firewall rule', 'A CSS grid', 'A DNS record'],
        answer: 0,
        explanation: '可以加 if 过滤。',
      },
      {
        prompt: 'What should you do if the line is hard to read?',
        options: ['Use a normal for loop', 'Delete Python', 'Ignore the data', 'Commit secrets'],
        answer: 0,
        explanation: '难读时改用普通 for 循环。',
      },
    ],
  },
  {
    id: 'read-py-venv',
    title: 'README: Create a virtual environment',
    category: 'python',
    source: 'Project README note',
    body: 'A virtual environment keeps project packages separate from the system Python. Create it with python -m venv .venv. Activate the environment before you install packages with pip. Then save the package list to requirements.txt so another computer can repeat the setup. If import fails, confirm the environment is active and the package name is correct. Never commit the .venv folder to Git.',
    translation: '虚拟环境让项目依赖与系统 Python 分开。用 python -m venv .venv 创建它。在用 pip 安装包之前先激活环境。然后把包列表保存到 requirements.txt，这样另一台电脑可以重复安装。如果 import 失败，确认环境已激活且包名正确。不要把 .venv 文件夹提交到 Git。',
    glossary: ['python', 'venv', 'pip', 'import', 'package'],
    questions: [
      {
        prompt: 'Why use a virtual environment?',
        options: ['To keep project packages separate', 'To change the monitor size', 'To replace HTTP', 'To delete Git'],
        answer: 0,
        explanation: '虚拟环境用来隔离项目依赖。',
      },
      {
        prompt: 'Which tool installs Python packages?',
        options: ['pip', 'flex', 'JOIN', 'CDN'],
        answer: 0,
        explanation: '用 pip 安装包。',
      },
      {
        prompt: 'Should .venv be committed to Git?',
        options: ['No', 'Yes, always', 'Only on Friday', 'Only with sudo'],
        answer: 0,
        explanation: '不要把 .venv 提交到 Git。',
      },
    ],
  },
  {
    id: 'read-db-join',
    title: 'SQL note: INNER JOIN for related rows',
    category: 'database',
    source: 'API documentation',
    body: 'A JOIN combines rows from two tables. INNER JOIN keeps only rows that match in both tables. LEFT JOIN keeps every row from the left table, even when the right side has no match. Always write the ON condition, or the query may create a huge result. Use clear table aliases so the SELECT list stays readable. After you write the query, check the row count before you trust the report.',
    translation: 'JOIN 把两张表的行组合起来。INNER JOIN 只保留两表都匹配的行。LEFT JOIN 保留左表的每一行，即使右边没有匹配。一定要写 ON 条件，否则查询可能产生巨大结果。使用清晰的表别名，让 SELECT 列表保持易读。写完查询后，先检查行数再相信报表。',
    glossary: ['join', 'table', 'query', 'select'],
    questions: [
      {
        prompt: 'What does INNER JOIN keep?',
        options: ['Only matching rows', 'Every unrelated file', 'CSS colors', 'Browser cookies'],
        answer: 0,
        explanation: 'INNER JOIN 只保留匹配行。',
      },
      {
        prompt: 'What happens if you forget the ON condition?',
        options: ['The result may become huge', 'The laptop shuts down', 'DNS is deleted', 'Margin becomes auto'],
        answer: 0,
        explanation: '缺少 ON 条件可能产生巨大结果。',
      },
      {
        prompt: 'What should you check before trusting a report?',
        options: ['The row count', 'The wallpaper', 'The mouse color', 'The room light'],
        answer: 0,
        explanation: '先检查查询返回的行数。',
      },
    ],
  },
  {
    id: 'read-db-txn',
    title: 'Database note: keep a transfer inside one transaction',
    category: 'database',
    source: 'Troubleshooting guide',
    body: 'A transaction groups several statements into one unit. If every statement succeeds, you commit. If one statement fails, you rollback, and the database returns to the previous state. This protects a money transfer: subtract from one account and add to another. Without a transaction, a crash in the middle can leave the data inconsistent. Keep transactions short so locks do not block other users for a long time.',
    translation: '事务把多条语句组成一个单元。如果每条语句都成功，就 commit。如果有一条失败，就 rollback，数据库回到之前的状态。这能保护转账：从一个账户扣款并加到另一个账户。没有事务时，中途崩溃可能让数据不一致。事务要尽量短，避免锁长时间阻塞其他用户。',
    glossary: ['transaction', 'commit', 'rollback', 'lock'],
    questions: [
      {
        prompt: 'What do you do when every statement succeeds?',
        options: ['Commit', 'Delete the table', 'Close the browser', 'Change the font'],
        answer: 0,
        explanation: '全部成功后 commit。',
      },
      {
        prompt: 'What do you do when one statement fails?',
        options: ['Rollback', 'Ignore the error', 'Publish the site', 'Increase padding'],
        answer: 0,
        explanation: '失败时 rollback。',
      },
      {
        prompt: 'Why keep a transaction short?',
        options: ['So locks do not block others for long', 'So CSS loads faster', 'So Git forgets history', 'So DNS becomes optional'],
        answer: 0,
        explanation: '短事务可以减少锁等待。',
      },
    ],
  },
  {
    id: 'read-net-http',
    title: 'API docs: read an HTTP response',
    category: 'network',
    source: 'API documentation',
    body: 'An HTTP request has a method, a URL, headers, and sometimes a body. GET reads data. POST sends new data. The response includes a status code. 200 means success. 404 means the resource was not found. 500 means the server failed. Check the Content-Type header before you parse JSON. If the request times out, retry with backoff instead of sending a flood of requests.',
    translation: 'HTTP 请求包含方法、URL、请求头，有时还有正文。GET 读取数据。POST 发送新数据。响应包含状态码。200 表示成功。404 表示资源未找到。500 表示服务器失败。解析 JSON 前先检查 Content-Type 头。如果请求超时，用退避重试，而不是瞬间发出大量请求。',
    glossary: ['http', 'header', 'status', 'timeout', 'retry'],
    questions: [
      {
        prompt: 'What does status 404 mean?',
        options: ['The resource was not found', 'The page is perfect', 'The database committed', 'The font loaded'],
        answer: 0,
        explanation: '404 表示资源未找到。',
      },
      {
        prompt: 'What should you check before parsing JSON?',
        options: ['The Content-Type header', 'The desktop wallpaper', 'The keyboard light', 'The Git stash only'],
        answer: 0,
        explanation: '解析前检查 Content-Type。',
      },
      {
        prompt: 'What should you do after a timeout?',
        options: ['Retry with backoff', 'Send unlimited requests', 'Delete the URL', 'Disable the network card'],
        answer: 0,
        explanation: '超时后应退避重试。',
      },
    ],
  },
  {
    id: 'read-net-dns',
    title: 'Network note: how DNS finds a server',
    category: 'network',
    source: 'MDN-style explanation',
    body: 'DNS translates a domain name into an IP address. The browser asks a resolver. The resolver may use a cache, or it may query other servers until it finds the answer. A TTL tells clients how long they may cache the record. If DNS fails, the site looks down even when the server is healthy. You can test lookup with dig or nslookup, and check whether the domain spelling is correct.',
    translation: 'DNS 把域名翻译成 IP 地址。浏览器询问解析器。解析器可能使用缓存，也可能继续询问其他服务器直到找到答案。TTL 告诉客户端这条记录可以缓存多久。如果 DNS 失败，即使服务器健康，网站也会看起来宕机。你可以用 dig 或 nslookup 测试解析，并检查域名拼写是否正确。',
    glossary: ['dns', 'domain', 'cache', 'browser', 'server'],
    questions: [
      {
        prompt: 'What does DNS translate?',
        options: ['A domain name into an IP address', 'CSS into Python', 'A commit into a cookie', 'Margin into padding'],
        answer: 0,
        explanation: 'DNS 把域名解析成 IP。',
      },
      {
        prompt: 'What does TTL control?',
        options: ['How long a record may be cached', 'The screen brightness', 'The Git branch name', 'The font size'],
        answer: 0,
        explanation: 'TTL 控制缓存时间。',
      },
      {
        prompt: 'What can you use to test lookup?',
        options: ['dig or nslookup', 'A paint program', 'A spreadsheet only', 'The volume button'],
        answer: 0,
        explanation: '可用 dig 或 nslookup 测试解析。',
      },
    ],
  },
  {
    id: 'read-ai-train',
    title: 'ML note: a simple training loop',
    category: 'ai-ml',
    source: 'MDN-style explanation',
    body: 'Training updates model weights so the loss becomes smaller. Each epoch reads the dataset in batches. For every batch, the model makes a prediction, the loss measures the error, and backpropagation computes gradients. The optimizer then updates the weights. If training accuracy is high but validation accuracy is low, the model may be overfitting. Stop early or add more data before you deploy the model.',
    translation: '训练会更新模型权重，让损失变小。每个 epoch 按 batch 读取数据集。对每个 batch，模型做出预测，损失衡量误差，反向传播计算梯度。然后优化器更新权重。如果训练准确率很高但验证准确率很低，模型可能过拟合。部署前应提前停止或增加更多数据。',
    glossary: ['model', 'loss', 'epoch', 'batch', 'gradient'],
    questions: [
      {
        prompt: 'What does training try to reduce?',
        options: ['Loss', 'Screen size', 'Git history', 'CSS margin'],
        answer: 0,
        explanation: '训练目标是降低 loss。',
      },
      {
        prompt: 'What computes gradients?',
        options: ['Backpropagation', 'A favicon', 'A cookie', 'A pull request'],
        answer: 0,
        explanation: '反向传播计算梯度。',
      },
      {
        prompt: 'What may be happening if validation accuracy is low?',
        options: ['Overfitting', 'Perfect generalization', 'A finished deploy', 'A closed laptop'],
        answer: 0,
        explanation: '验证集表现差可能是过拟合。',
      },
    ],
  },
  {
    id: 'read-ai-rag',
    title: 'AI note: retrieval augmented generation',
    category: 'ai-ml',
    source: 'API documentation',
    body: 'RAG means retrieval augmented generation. The system first searches a document store for passages related to the question. Then it puts those passages into the prompt and asks the model to answer. This helps the model use private notes instead of guessing. Chunk size and embedding quality affect retrieval. Always show citations so the reader can check the source. If retrieval returns nothing useful, the model should say it does not know.',
    translation: 'RAG 表示检索增强生成。系统先在文档库中搜索与问题相关的段落，再把这些段落放进提示词，让模型作答。这能帮助模型使用私有笔记，而不是靠猜测。切块大小和嵌入质量会影响检索。一定要显示引用，方便读者核对来源。如果检索没有返回有用内容，模型应该说明自己不知道。',
    glossary: ['prompt', 'embedding', 'model', 'token'],
    questions: [
      {
        prompt: 'What does RAG do first?',
        options: ['Search for related passages', 'Delete the database', 'Compile CSS', 'Reboot the router'],
        answer: 0,
        explanation: 'RAG 先检索相关段落。',
      },
      {
        prompt: 'Why show citations?',
        options: ['So the reader can check the source', 'To hide the answer', 'To slow the network', 'To break the prompt'],
        answer: 0,
        explanation: '引用方便核对来源。',
      },
      {
        prompt: 'What should the model do if retrieval finds nothing useful?',
        options: ['Say it does not know', 'Invent a confident answer', 'Crash the browser', 'Drop all tables'],
        answer: 0,
        explanation: '没有依据时应承认不知道。',
      },
    ],
  },
  {
    id: 'read-err-stack',
    title: 'Debug guide: read a stack trace calmly',
    category: 'errors',
    source: 'Error troubleshooting guide',
    body: 'A stack trace shows the function calls that led to an error. Read it from the top message, then find the first line that belongs to your code. Library frames are useful, but your own file is usually the best place to start. Copy the exact error text into a search box. Check recent changes in Git if the bug appeared today. After you fix it, add a small test so the same failure does not return.',
    translation: '堆栈跟踪显示导致错误的函数调用。先读顶部消息，再找到第一行属于你自己代码的位置。库的调用帧有用，但你自己的文件通常是最好的起点。把完整错误文本复制到搜索框。如果 bug 是今天出现的，检查 Git 里最近的改动。修好后加一个小测试，避免同样的失败再次出现。',
    glossary: ['error', 'function', 'debug', 'commit'],
    questions: [
      {
        prompt: 'What does a stack trace show?',
        options: ['Function calls that led to an error', 'The weather forecast', 'CSS color names', 'A list of fonts'],
        answer: 0,
        explanation: '堆栈跟踪显示导致错误的函数调用。',
      },
      {
        prompt: 'Where should you usually start?',
        options: ['The first line that belongs to your code', 'A random library frame only', 'The desktop icon', 'The power button'],
        answer: 0,
        explanation: '通常从自己代码的第一处相关行开始。',
      },
      {
        prompt: 'What should you add after the fix?',
        options: ['A small test', 'A secret key in Git', 'An infinite loop', 'A broken link'],
        answer: 0,
        explanation: '修复后应补一个小测试。',
      },
    ],
  },
  {
    id: 'read-net-rest',
    title: 'API docs: design a small REST endpoint',
    category: 'network',
    source: 'API documentation',
    body: 'A REST endpoint uses a clear URL and an HTTP method. GET /words returns a list. GET /words/12 returns one item. POST /words creates a new item and should return status 201. Use JSON for the request and response body. Validate input on the server, and return 400 when a field is missing. Document each field in the API guide so frontend developers do not guess.',
    translation: 'REST 接口使用清晰的 URL 和 HTTP 方法。GET /words 返回列表。GET /words/12 返回单个条目。POST /words 创建新条目，并应返回状态码 201。请求和响应正文使用 JSON。在服务器上校验输入，字段缺失时返回 400。在 API 指南中写清每个字段，避免前端开发者靠猜测。',
    glossary: ['http', 'json', 'status', 'request', 'response'],
    questions: [
      {
        prompt: 'Which method creates a new item?',
        options: ['POST', 'margin', 'clone', 'SELECT only'],
        answer: 0,
        explanation: 'POST 用来创建新条目。',
      },
      {
        prompt: 'What status should a successful create return?',
        options: ['201', '000', '999', '12'],
        answer: 0,
        explanation: '创建成功通常返回 201。',
      },
      {
        prompt: 'What should the server return when a field is missing?',
        options: ['400', 'A blank page with no status', 'A CSS file', 'A Git branch'],
        answer: 0,
        explanation: '字段缺失应返回 400。',
      },
    ],
  },
];

/** 按 id 查找短文 */
export const PASSAGE_BY_ID: Map<string, ReadingPassage> = new Map(
  READING_PASSAGES.map((passage) => [passage.id, passage])
);
