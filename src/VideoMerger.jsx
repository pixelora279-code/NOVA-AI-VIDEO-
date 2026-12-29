import React, { useEffect, useRef, useState } from 'react';
import {
  Film, Upload, ArrowUp, ArrowDown, Trash2, Download,
  Scissors, LoaderCircle, X, Clock3, HardDrive, Plus
} from 'lucide-react';

const CORE_BASE = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm';
const MAX_CLIPS = 12;

function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  return bytes >= 1024 ** 3
    ? (bytes / 1024 ** 3).toFixed(2) + ' GB'
    : (bytes / 1024 ** 2).toFixed(1) + ' MB';
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'جارٍ قراءة المدة...';
  const total = Math.floor(seconds);
  return [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60]
    .map((n, i) => i === 0 ? String(n).padStart(2, '0') : String(n).padStart(2, '0'))
    .join(':');
}

export default function VideoMerger() {
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [quality, setQuality] = useState('balanced');
  const ffmpegRef = useRef(null);
  const inputRef = useRef(null);
  const stageRef = useRef(0);
  const objectUrlsRef = useRef(new Set());
  const outputUrlRef = useRef('');
  const lastLogRef = useRef('');
  const stepRef = useRef('بدء التشغيل');
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);

  useEffect(() => () => {
    objectUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
    if (outputUrlRef.current) URL.revokeObjectURL(outputUrlRef.current);
  }, []);

  function clearResult() {
    if (outputUrlRef.current) URL.revokeObjectURL(outputUrlRef.current);
    outputUrlRef.current = '';
    setResult('');
  }

  function add(list) {
    if (busy) return;
    const incoming = Array.from(list || []).filter(file =>
      file.type.startsWith('video/') || /\.(mp4|mov|webm|mkv|avi|m4v)$/i.test(file.name)
    );
    if (!incoming.length) {
      setError('لم يتم العثور على ملفات فيديو مدعومة. اختاري ملف فيديو ثم حاولي مرة أخرى.');
      return;
    }
    const remaining = MAX_CLIPS - files.length;
    if (remaining <= 0) {
      setError('الحد الأقصى 12 مقطعًا في عملية الدمج الواحدة.');
      return;
    }
    const accepted = incoming.slice(0, remaining).map((file, index) => ({
      id: file.name + file.size + file.lastModified + Date.now() + index,
      file,
      name: file.name,
      size: file.size,
      url: URL.createObjectURL(file),
      duration: 0
    }));
    accepted.forEach(file => objectUrlsRef.current.add(file.url));
    setFiles(old => [...old, ...accepted]);
    clearResult();
    setError('');
    setNotice(incoming.length > remaining
      ? 'تمت إضافة أول ' + remaining + ' مقاطع فقط للوصول إلى الحد الأقصى.'
      : '');
    if (inputRef.current) inputRef.current.value = '';
  }

  function updateDuration(id, duration) {
    if (Number.isFinite(duration) && duration > 0) {
      setFiles(old => old.map(file => file.id === id ? { ...file, duration } : file));
    }
  }

  function move(index, direction) {
    setFiles(old => {
      const next = [...old];
      const target = index + direction;
      if (target < 0 || target >= next.length) return old;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    clearResult();
  }

  function remove(index) {
    setFiles(old => {
      const removed = old[index];
      if (removed) { URL.revokeObjectURL(removed.url); objectUrlsRef.current.delete(removed.url); }
      return old.filter((_, current) => current !== index);
    });
    clearResult();
  }

  function clearAll() {
    files.forEach(file => { URL.revokeObjectURL(file.url); objectUrlsRef.current.delete(file.url); });
    setFiles([]);
    clearResult();
    setError('');
    setNotice('');
    setStatus('');
    setProgress(0);
  }

  async function merge() {
    if (files.length < 2 || busy) return;
    if (totalBytes > 700 * 1024 * 1024) {
      setError('حجم الملفات أكبر من 700 MB. لتجنب امتلاء ذاكرة الهاتف، جرّبي تقسيمها إلى عمليتي دمج.');
      return;
    }

    setBusy(true);
    setProgress(1);
    setError('');
    setNotice('');
    clearResult();
    setStatus('تحميل محرك معالجة الفيديو لأول مرة...');
    stepRef.current = 'تحميل مكتبات الدمج';
    lastLogRef.current = '';
    let engine;

    try {
      const { FFmpeg } = await import('@ffmpeg/ffmpeg');
      const { fetchFile, toBlobURL } = await import('@ffmpeg/util');

      if (!ffmpegRef.current) {
        engine = new FFmpeg();
        engine.on('progress', ({ progress: current }) => {
          const fraction = Math.max(0, Math.min(1, current || 0));
          setProgress(Math.min(90, Math.round(((stageRef.current + fraction) / files.length) * 88) + 2));
        });
        engine.on('log', ({ message }) => {
          if (message) lastLogRef.current = String(message).slice(-220);
        });
        stepRef.current = 'تحميل ملفات محرك FFmpeg من شبكة CDN';
        await engine.load({
          coreURL: await toBlobURL(CORE_BASE + '/ffmpeg-core.js', 'text/javascript'),
          wasmURL: await toBlobURL(CORE_BASE + '/ffmpeg-core.wasm', 'application/wasm')
        });
        ffmpegRef.current = engine;
      } else {
        engine = ffmpegRef.current;
      }

      const normalized = [];
      for (let index = 0; index < files.length; index++) {
        const item = files[index];
        const inputName = 'nova_input_' + index;
        const outputName = 'nova_clip_' + index + '.mp4';
        stepRef.current = 'قراءة المقطع ' + (index + 1) + ': ' + item.name;
        setStatus('تجهيز المقطع ' + (index + 1) + ' من ' + files.length + ': ' + item.name);
        await engine.writeFile(inputName, await fetchFile(item.file));

        stepRef.current = 'فحص المسار الصوتي للمقطع ' + (index + 1);
        let hasAudio = true;
        try {
          const probeCode = await engine.exec(['-i', inputName, '-map', '0:a:0', '-t', '0.1', '-f', 'null', '-']);
          hasAudio = probeCode === 0;
        } catch {
          hasAudio = false;
        }

        const common = [
          '-i', inputName
        ];
        if (!hasAudio) {
          common.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100');
        }

        const videoFilter = 'scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30';
        const args = [
          '-y', ...common,
          '-map', '0:v:0',
          '-map', hasAudio ? '0:a:0' : '1:a:0',
          '-vf', videoFilter,
          '-r', '30',
          '-c:v', 'libx264',
          '-preset', 'ultrafast',
          '-crf', quality === 'high' ? '20' : '25',
          '-pix_fmt', 'yuv420p',
          '-c:a', 'aac',
          '-b:a', '128k',
          '-ar', '44100',
          '-ac', '2',
          '-shortest',
          '-movflags', '+faststart',
          outputName
        ];
        stepRef.current = 'تحويل المقطع ' + (index + 1) + ' إلى MP4';
        const convertCode = await engine.exec(args);
        if (convertCode !== 0) throw new Error('تعذر تحويل المقطع: ' + item.name);
        normalized.push(outputName);
        stageRef.current = index + 1;
        setProgress(Math.round(((index + 1) / files.length) * 88) + 2);
        try { await engine.deleteFile(inputName); } catch {}
      }

      stepRef.current = 'تجميع ملفات MP4 بالترتيب';
      setStatus('تجميع المقاطع بالترتيب المحدد...');
      const list = normalized.map(name => "file '" + name + "'").join('\n');
      await engine.writeFile('nova_concat.txt', new TextEncoder().encode(list));
      const concatCode = await engine.exec([
        '-y', '-f', 'concat', '-safe', '0', '-i', 'nova_concat.txt',
        '-c', 'copy', '-movflags', '+faststart', 'nova_final.mp4'
      ]);
      if (concatCode !== 0) throw new Error('تعذر تجميع المقاطع بعد تحويلها.');

      stepRef.current = 'إضافة علامة NOVA المائية';
      setStatus('إضافة شعار NOVA أسفل الفيديو...');
      const watermarkImage = new Image();
      watermarkImage.src = '/nova-watermark.svg';
      await new Promise((resolve, reject) => {
        watermarkImage.onload = resolve;
        watermarkImage.onerror = () => reject(new Error('تعذر تحميل شعار NOVA'));
      });
      const watermarkCanvas = document.createElement('canvas');
      watermarkCanvas.width = 560;
      watermarkCanvas.height = 150;
      watermarkCanvas.getContext('2d').drawImage(watermarkImage, 0, 0, 560, 150);
      const watermarkBlob = await new Promise(resolve => watermarkCanvas.toBlob(resolve, 'image/png'));
      if (!watermarkBlob) throw new Error('تعذر تجهيز شعار NOVA');
      await engine.writeFile('nova_watermark.png', new Uint8Array(await watermarkBlob.arrayBuffer()));
      const watermarkCode = await engine.exec([
        '-y', '-i', 'nova_final.mp4', '-i', 'nova_watermark.png',
        '-filter_complex', '[1:v]scale=220:-1,format=rgba,colorchannelmixer=aa=0.78[wm];[0:v][wm]overlay=W-w-24:H-h-24:format=auto',
        '-map', '0:v:0', '-map', '0:a?', '-c:v', 'libx264', '-preset', 'ultrafast',
        '-crf', quality === 'high' ? '20' : '25', '-pix_fmt', 'yuv420p',
        '-c:a', 'copy', '-movflags', '+faststart', 'nova_watermarked.mp4'
      ]);
      if (watermarkCode !== 0) throw new Error('تعذرت إضافة علامة NOVA إلى الفيديو.');
      stepRef.current = 'قراءة ملف MP4 النهائي';
      setStatus('تجهيز ملف الفيديو النهائي...');
      const data = await engine.readFile('nova_watermarked.mp4');
      const outputBlob = new Blob([data], { type: 'video/mp4' });
      const outputUrl = URL.createObjectURL(outputBlob);
      outputUrlRef.current = outputUrl;
      setResult(outputUrl);
      setProgress(100);
      setStatus('تم الدمج بنجاح! أصبح الفيديو جاهزًا للمعاينة والتنزيل.');
      for (const name of [...normalized, 'nova_concat.txt', 'nova_final.mp4', 'nova_watermark.png', 'nova_watermarked.mp4']) {
        try { await engine.deleteFile(name); } catch {}
      }
    } catch (exception) {
      const message = exception?.message || (typeof exception === 'string' ? exception : String(exception)) || 'سبب غير محدد';
      const detail = lastLogRef.current ? ' آخر سجل من المحرك: ' + lastLogRef.current : '';
      setError('فشلت خطوة: ' + stepRef.current + '. السبب: ' + message + '.' + detail + ' جرّبي مقطعين MP4 قصيرين أولًا، وإذا استمر الخطأ أرسلي نص الرسالة كاملًا.');
      setStatus('');
    } finally {
      stageRef.current = 0;
      setBusy(false);
    }
  }

  return (
    <div className="video-wrap">
      <div className="video-head">
        <small>✦ NOVA VIDEO TOOLS</small>
        <h1>استوديو <span style={{ color: '#b99fff' }}>دمج الفيديو</span></h1>
        <p>اجمعي عدة مقاطع في فيديو واحد، رتّبي المشاهد، وشاهدي النتيجة قبل تنزيلها.</p>
      </div>

      <section className="video-card">
        <label className="video-drop">
          <Upload size={27} />
          <h3>أضيفي مقاطع الفيديو</h3>
          <small>اختاري أكثر من فيديو من هاتفك أو جهازك</small>
          <input ref={inputRef} type="file" accept="video/*,.mp4,.mov,.webm,.mkv,.avi,.m4v" multiple onChange={event => add(event.target.files)} />
        </label>

        <div className="video-stats">
          <span><Film size={15} /> {files.length} / {MAX_CLIPS} مقاطع</span>
          <span><HardDrive size={15} /> {formatSize(totalBytes)}</span>
          <span><Clock3 size={15} /> {formatDuration(files.reduce((sum, file) => sum + file.duration, 0))}</span>
        </div>

        {notice && <div className="video-success">{notice}</div>}

        {files.length > 0 && (
          <>
            <div className="video-list">
              {files.map((file, index) => (
                <div className="video-item" key={file.id}>
                  <video
                    src={file.url}
                    controls
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={event => updateDuration(file.id, event.currentTarget.duration)}
                  />
                  <div className="vname">
                    <b>{index + 1}. {file.name}</b>
                    <div className="video-muted">{formatSize(file.size)} · {formatDuration(file.duration)}</div>
                  </div>
                  <div className="video-actions">
                    <button type="button" title="تحريك لأعلى" aria-label="تحريك لأعلى" onClick={() => move(index, -1)} disabled={index === 0 || busy}><ArrowUp size={15} /></button>
                    <button type="button" title="تحريك لأسفل" aria-label="تحريك لأسفل" onClick={() => move(index, 1)} disabled={index === files.length - 1 || busy}><ArrowDown size={15} /></button>
                    <button type="button" title="حذف المقطع" aria-label="حذف المقطع" onClick={() => remove(index)} disabled={busy}><Trash2 size={15} /></button>
                  </div>
                </div>
              ))}
            </div>
            <div className="video-toolbar">
              <button type="button" className="video-secondary" onClick={() => inputRef.current?.click()} disabled={busy}><Plus size={15} /> إضافة مقاطع</button>
              <button type="button" className="video-secondary" onClick={clearAll} disabled={busy}><X size={15} /> مسح الكل</button>
            </div>
          </>
        )}

        <div className="video-quality">
          <label htmlFor="nova-video-quality">جودة التصدير</label>
          <select id="nova-video-quality" value={quality} onChange={event => setQuality(event.target.value)} disabled={busy}>
            <option value="balanced">متوازنة – مناسبة للهاتف</option>
            <option value="high">عالية – حجم أكبر</option>
          </select>
        </div>

        <button className="video-primary" onClick={merge} disabled={files.length < 2 || busy}>
          {busy ? <><LoaderCircle size={17} className="video-spin" /> جارٍ تجهيز الفيديو...</> : <><Scissors size={17} /> دمج المقاطع وتصدير MP4</>}
        </button>

        {busy && (
          <>
            <div className="video-progress"><span style={{ width: progress + '%' }} /></div>
            <div className="video-muted video-status">{status} · {progress}%</div>
          </>
        )}

        {error && <div className="video-warn" role="alert">{error}</div>}

        {result && (
          <div className="video-output">
            <div className="video-success">{status}</div>
            <video className="video-result" src={result} controls playsInline />
            <a className="video-primary" href={result} download="NOVA-merged-video.mp4">
              <Download size={17} /> تنزيل الفيديو النهائي MP4
            </a>
          </div>
        )}

        <div className="video-warn">
          <b>ملاحظات مهمة:</b>
          <ul>
            <li>تتم المعالجة داخل المتصفح، ولا نرفع مقاطعك إلى خادم NOVA.</li>
            <li>أول تشغيل يحتاج تنزيل محرك FFmpeg، لذلك يلزم اتصال إنترنت جيد.</li>
            <li>يتم توحيد المقاطع إلى مقاس 720p ومعدل 30 إطارًا في الثانية لتسهيل دمج صيغ ومقاسات مختلفة.</li>
            <li>الحد الأقصى 12 مقطعًا و700 MB إجمالًا لتقليل احتمالات نفاد ذاكرة الهاتف. يفضّل عدم مغادرة الصفحة أثناء الدمج.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
