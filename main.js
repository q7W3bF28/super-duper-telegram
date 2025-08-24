// 全局变量
let uploadedImages = [];
let isOrdered = false;
let pdfWorker = null;
let sortable = null;
let currentProcessCanceled = false;

// DOM元素
const fileInput = document.getElementById('image-upload');
const uploadArea = document.getElementById('upload-area');
const imagePreviewArea = document.getElementById('image-preview-area');
const emptyState = document.getElementById('empty-state');
const pageSizeSelect = document.getElementById('page-size');
const marginInput = document.getElementById('margin');
const marginRange = document.getElementById('margin-range');
const orientationSelect = document.getElementById('orientation');
const imageFitSelect = document.getElementById('image-fit');
const qualityInput = document.getElementById('quality');
const qualityRange = document.getElementById('quality-range');
const filenameInput = document.getElementById('filename');
const generatePreviewBtn = document.getElementById('generate-preview');
const generatePdfBtn = document.getElementById('generate-pdf');
const pdfPreviewArea = document.getElementById('pdf-preview');
const pdfSection = document.getElementById('pdf-section');
const closePreviewBtn = document.getElementById('close-preview');
const progressContainer = document.getElementById('progress-container');
const progressBar = document.getElementById('progress-bar');
const progressText = document.getElementById('progress-text');
const progressDetail = document.getElementById('progress-detail');
const cancelProcessBtn = document.getElementById('cancel-process');
const imageCount = document.getElementById('image-count');
const orderAlert = document.getElementById('order-alert');
const orderMessage = document.getElementById('order-message');
const fixOrderBtn = document.getElementById('fix-order');
const ignoreOrderBtn = document.getElementById('ignore-order');
const clearAllBtn = document.getElementById('clear-all');
const autoSortBtn = document.getElementById('auto-sort');
const reverseOrderBtn = document.getElementById('reverse-order');
const toast = document.getElementById('toast');
const imageModal = document.getElementById('image-modal');
const modalImage = document.getElementById('modal-image');
const modalFilename = document.getElementById('modal-filename');
const modalIndex = document.getElementById('modal-index');
const closeModalBtn = document.getElementById('close-modal');
const prevImageBtn = document.getElementById('prev-image');
const nextImageBtn = document.getElementById('next-image');

// 初始化
document.addEventListener('DOMContentLoaded', init);

function init() {
    // 设置事件监听器
    setupEventListeners();
    
    // 初始化Web Worker
    if (window.Worker) {
        pdfWorker = new Worker('worker.js');
        pdfWorker.onmessage = handleWorkerMessage;
    } else {
        console.warn('Web Workers not supported, using main thread for PDF generation');
    }
    
    // 加载保存的设置
    loadSettings();
}

function setupEventListeners() {
    // 文件上传事件
    fileInput.addEventListener('change', handleFileUpload);
    
    // 拖放事件
    uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.classList.add('dragover');
    });
    
    uploadArea.addEventListener('dragleave', () => {
        uploadArea.classList.remove('dragover');
    });
    
    uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadArea.classList.remove('dragover');
        fileInput.files = e.dataTransfer.files;
        handleFileUpload({ target: fileInput });
    });
    
    // 范围输入和数字输入的同步
    marginRange.addEventListener('input', () => {
        marginInput.value = marginRange.value;
        saveSettings();
    });
    
    marginInput.addEventListener('change', () => {
        marginRange.value = marginInput.value;
        saveSettings();
    });
    
    qualityRange.addEventListener('input', () => {
        qualityInput.value = qualityRange.value;
        saveSettings();
    });
    
    qualityInput.addEventListener('change', () => {
        qualityRange.value = qualityInput.value;
        saveSettings();
    });
    
    // 生成预览事件
    generatePreviewBtn.addEventListener('click', generatePreview);
    
    // 生成PDF事件
    generatePdfBtn.addEventListener('click', generatePDF);
    
    // 关闭预览
    closePreviewBtn.addEventListener('click', () => {
        pdfSection.style.display = 'none';
    });
    
    // 取消处理
    cancelProcessBtn.addEventListener('click', () => {
        currentProcessCanceled = true;
        if (pdfWorker) {
            pdfWorker.terminate();
            pdfWorker = new Worker('worker.js');
            pdfWorker.onmessage = handleWorkerMessage;
        }
        hideProgress();
        showToast('生成已取消', 'warning');
    });
    
    // 清空所有图片
    clearAllBtn.addEventListener('click', clearAllImages);
    
    // 自动排序
    autoSortBtn.addEventListener('click', autoSortImages);
    
    // 反转顺序
    reverseOrderBtn.addEventListener('click', reverseImageOrder);
    
    // 修正顺序
    fixOrderBtn.addEventListener('click', fixImageOrder);
    
    // 忽略顺序警告
    ignoreOrderBtn.addEventListener('click', () => {
        orderAlert.style.display = 'none';
        isOrdered = true;
        showToast('已忽略顺序警告', 'warning');
    });
    
    // 设置变化时保存
    pageSizeSelect.addEventListener('change', saveSettings);
    marginInput.addEventListener('change', saveSettings);
    orientationSelect.addEventListener('change', saveSettings);
    imageFitSelect.addEventListener('change', saveSettings);
    qualityInput.addEventListener('change', saveSettings);
    filenameInput.addEventListener('change', saveSettings);
    
    // 图片查看模态框
    closeModalBtn.addEventListener('click', () => {
        imageModal.style.display = 'none';
    });
    
    prevImageBtn.addEventListener('click', showPrevImage);
    nextImageBtn.addEventListener('click', showNextImage);
    
    // 点击模态框背景关闭
    imageModal.addEventListener('click', (e) => {
        if (e.target === imageModal) {
            imageModal.style.display = 'none';
        }
    });
    
    // 键盘导航
    document.addEventListener('keydown', (e) => {
        if (imageModal.style.display === 'block') {
            if (e.key === 'Escape') {
                imageModal.style.display = 'none';
            } else if (e.key === 'ArrowLeft') {
                showPrevImage();
            } else if (e.key === 'ArrowRight') {
                showNextImage();
            }
        }
    });
}

function handleFileUpload(e) {
    const files = e.target.files;
    if (files.length === 0) return;
    
    // 检查文件类型
    const validImageTypes = [
        'image/jpeg', 'image/png', 'image/gif', 'image/webp', 
        'image/bmp', 'image/tiff', 'image/svg+xml', 
        'image/heic', 'image/heif'
    ];
    const invalidFiles = Array.from(files).filter(file => !validImageTypes.includes(file.type));
    
    if (invalidFiles.length > 0) {
        showToast(`有 ${invalidFiles.length} 个文件不是有效的图片格式`, 'error');
        // 只处理有效的图片文件
        e.target.value = '';
    }
    
    const validFiles = Array.from(files).filter(file => validImageTypes.includes(file.type));
    
    if (validFiles.length === 0) return;
    
    // 隐藏空状态
    emptyState.style.display = 'none';
    
    // 读取上传的图片文件
    let processedCount = 0;
    const totalFiles = validFiles.length;
    
    for (const file of validFiles) {
        const reader = new FileReader();
        reader.onload = (event) => {
            processedCount++;
            
            const img = new Image();
            img.src = event.target.result;
            img.onload = () => {
                const imageItem = createImageItem(img, file.name, uploadedImages.length + 1);
                imagePreviewArea.appendChild(imageItem);
                
                // 保存图片信息
                uploadedImages.push({
                    src: event.target.result,
                    name: file.name,
                    element: imageItem,
                    index: uploadedImages.length + 1,
                    file: file
                });
                
                // 更新图片计数
                updateImageCount();
                
                // 当所有图片都加载完成后，检测文件名顺序
                if (processedCount === totalFiles) {
                    checkFileNameOrder();
                    initSortable();
                }
            };
            
            img.onerror = () => {
                processedCount++;
                showToast(`图片 ${file.name} 加载失败`, 'error');
                
                // 即使有图片加载失败，也要继续处理其他图片
                if (processedCount === totalFiles) {
                    checkFileNameOrder();
                    initSortable();
                }
            };
        };
        
        reader.onerror = () => {
            processedCount++;
            showToast(`读取文件 ${file.name} 时出错`, 'error');
            
            if (processedCount === totalFiles) {
                checkFileNameOrder();
                initSortable();
            }
        };
        
        reader.readAsDataURL(file);
    }
    
    showToast(`成功上传 ${validFiles.length} 张图片`, 'success');
}

function createImageItem(img, filename, index) {
    const div = document.createElement('div');
    div.className = 'image-item';
    div.draggable = true;
    div.dataset.filename = filename;
    
    // 图片序号
    const numberDiv = document.createElement('div');
    numberDiv.className = 'image-number';
    numberDiv.textContent = index;
    
    // 控制按钮
    const controlsDiv = document.createElement('div');
    controlsDiv.className = 'image-controls';
    
    // 删除按钮
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'control-btn delete';
    deleteBtn.innerHTML = '<i class="fas fa-trash"></i>';
    deleteBtn.title = '删除图片';
    deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeImage(div);
    });
    
    // 查看按钮
    const zoomBtn = document.createElement('button');
    zoomBtn.className = 'control-btn zoom';
    zoomBtn.innerHTML = '<i class="fas fa-search-plus"></i>';
    zoomBtn.title = '查看大图';
    zoomBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        showImageModal(div);
    });
    
    // 拖拽按钮
    const dragBtn = document.createElement('button');
    dragBtn.className = 'control-btn drag';
    dragBtn.innerHTML = '<i class="fas fa-grip-vertical"></i>';
    dragBtn.title = '拖拽调整顺序';
    
    controlsDiv.appendChild(zoomBtn);
    controlsDiv.appendChild(deleteBtn);
    controlsDiv.appendChild(dragBtn);
    
    const imgElement = document.createElement('img');
    imgElement.src = img.src;
    imgElement.alt = filename;
    
    const nameSpan = document.createElement('div');
    nameSpan.className = 'filename';
    nameSpan.textContent = filename;
    
    // 双击查看大图
    div.addEventListener('dblclick', () => {
        showImageModal(div);
    });
    
    div.appendChild(numberDiv);
    div.appendChild(controlsDiv);
    div.appendChild(imgElement);
    div.appendChild(nameSpan);
    
    return div;
}

function showImageModal(element) {
    const imgElement = element.querySelector('img');
    const src = imgElement.src;
    const filename = element.dataset.filename;
    
    // 找到当前图片的索引
    const currentIndex = uploadedImages.findIndex(img => img.src === src);
    
    if (currentIndex === -1) return;
    
    // 设置模态框内容
    modalImage.src = src;
    modalFilename.textContent = filename;
    modalIndex.textContent = `${currentIndex + 1} / ${uploadedImages.length}`;
    
    // 显示模态框
    imageModal.style.display = 'block';
    
    // 更新导航按钮状态
    prevImageBtn.disabled = currentIndex === 0;
    nextImageBtn.disabled = currentIndex === uploadedImages.length - 1;
    
    // 存储当前索引
    modalImage.dataset.currentIndex = currentIndex;
}

function showPrevImage() {
    let currentIndex = parseInt(modalImage.dataset.currentIndex);
    if (currentIndex > 0) {
        currentIndex--;
        const imageItem = imagePreviewArea.querySelectorAll('.image-item')[currentIndex];
        showImageModal(imageItem);
    }
}

function showNextImage() {
    let currentIndex = parseInt(modalImage.dataset.currentIndex);
    if (currentIndex < uploadedImages.length - 1) {
        currentIndex++;
        const imageItem = imagePreviewArea.querySelectorAll('.image-item')[currentIndex];
        showImageModal(imageItem);
    }
}

function removeImage(element) {
    const imgElement = element.querySelector('img');
    const src = imgElement.src;
    
    // 从数组中移除
    uploadedImages = uploadedImages.filter(img => img.src !== src);
    
    // 从DOM中移除
    element.remove();
    
    // 更新序号
    updateImageNumbers();
    
    // 更新计数
    updateImageCount();
    
    // 重新检查顺序
    if (uploadedImages.length > 0) {
        checkFileNameOrder();
    } else {
        orderAlert.style.display = 'none';
        emptyState.style.display = 'block';
    }
    
    showToast('图片已删除', 'warning');
}

function updateImageNumbers() {
    const items = imagePreviewArea.querySelectorAll('.image-item');
    items.forEach((item, index) => {
        const numberDiv = item.querySelector('.image-number');
        numberDiv.textContent = index + 1;
        
        // 更新数组中的索引
        const imgElement = item.querySelector('img');
        const src = imgElement.src;
        const imageObj = uploadedImages.find(img => img.src === src);
        if (imageObj) {
            imageObj.index = index + 1;
        }
    });
}

function updateImageCount() {
    imageCount.textContent = uploadedImages.length;
}

function checkFileNameOrder() {
    if (uploadedImages.length <= 1) {
        isOrdered = true;
        orderAlert.style.display = 'none';
        return;
    }
    
    // 提取所有文件名
    const filenames = uploadedImages.map(img => img.name);
    
    // 尝试按自然顺序排序（考虑数字顺序）
    const sortedFilenames = filenames.slice().sort(naturalSort);
    
    // 检查排序后的顺序是否与原顺序一致
    isOrdered = filenames.every((name, index) => name === sortedFilenames[index]);
    
    if (!isOrdered) {
        // 显示警告信息
        orderAlert.style.display = 'flex';
        orderMessage.textContent = '检测到图片文件名顺序不正确，可能导致阅读顺序混乱';
    } else {
        orderAlert.style.display = 'none';
    }
}

function naturalSort(a, b) {
    // 提取文件名中的数字部分进行比较
    const aNumMatch = a.match(/(\d+)/g);
    const bNumMatch = b.match(/(\d+)/g);
    
    // 如果两个文件名都包含数字，按数字排序
    if (aNumMatch && bNumMatch) {
        // 比较每个数字部分
        for (let i = 0; i < Math.min(aNumMatch.length, bNumMatch.length); i++) {
            const aNum = parseInt(aNumMatch[i]);
            const bNum = parseInt(bNumMatch[i]);
            
            if (aNum !== bNum) {
                return aNum - bNum;
            }
        }
        
        // 如果数字部分相同，比较字符串部分
        return a.localeCompare(b, 'zh-CN', { numeric: true });
    }
    
    // 否则按字符串比较
    return a.localeCompare(b, 'zh-CN', { numeric: true });
}

function initSortable() {
    // 销毁现有的Sortable实例（如果存在）
    if (sortable) {
        sortable.destroy();
    }
    
    // 初始化Sortable实例
    sortable = Sortable.create(imagePreviewArea, {
        animation: 150,
        handle: '.control-btn.drag',
        ghostClass: 'sortable-ghost',
        chosenClass: 'sortable-chosen',
        dragClass: 'sortable-drag',
        onStart: function() {
            document.body.style.cursor = 'grabbing';
        },
        onEnd: function() {
            document.body.style.cursor = '';
            
            // 当排序结束时，更新图片顺序
            const newOrder = [];
            const items = imagePreviewArea.querySelectorAll('.image-item');
            
            items.forEach((item, index) => {
                const imgElement = item.querySelector('img');
                const src = imgElement.src;
                
                // 找到对应的图片对象
                const imageObj = uploadedImages.find(img => img.src === src);
                if (imageObj) {
                    imageObj.index = index + 1;
                    newOrder.push(imageObj);
                }
            });
            
            uploadedImages = newOrder;
            updateImageNumbers();
            isOrdered = false; // 用户手动调整后，标记为无序
            
            // 显示提示
            showToast('图片顺序已手动调整', 'success');
            
            // 重新检查顺序
            checkFileNameOrder();
        }
    });
}

function autoSortImages() {
    if (uploadedImages.length === 0) {
        showToast('没有可排序的图片', 'warning');
        return;
    }
    
    // 按文件名自然排序
    uploadedImages.sort((a, b) => naturalSort(a.name, b.name));
    
    // 更新DOM
    imagePreviewArea.innerHTML = '';
    uploadedImages.forEach((img, index) => {
        img.index = index + 1;
        const imageItem = createImageItem(new Image(), img.name, img.index);
        imageItem.querySelector('img').src = img.src;
        imagePreviewArea.appendChild(imageItem);
    });
    
    // 重新初始化排序
    initSortable();
    
    // 更新状态
    isOrdered = true;
    orderAlert.style.display = 'none';
    
    showToast('图片已按文件名自动排序', 'success');
}

function reverseImageOrder() {
    if (uploadedImages.length === 0) {
        showToast('没有可排序的图片', 'warning');
        return;
    }
    
    // 反转数组顺序
    uploadedImages.reverse();
    
    // 更新DOM
    imagePreviewArea.innerHTML = '';
    uploadedImages.forEach((img, index) => {
        img.index = index + 1;
        const imageItem = createImageItem(new Image(), img.name, img.index);
        imageItem.querySelector('img').src = img.src;
        imagePreviewArea.appendChild(imageItem);
    });
    
    // 重新初始化排序
    initSortable();
    
    // 更新状态
    isOrdered = false;
    checkFileNameOrder();
    
    showToast('图片顺序已反转', 'success');
}

function fixImageOrder() {
    autoSortImages();
}

function clearAllImages() {
    if (uploadedImages.length === 0) {
        showToast('没有可清空的图片', 'warning');
        return;
    }
    
    if (confirm('确定要清空所有图片吗？此操作不可撤销。')) {
        uploadedImages = [];
        imagePreviewArea.innerHTML = '';
        pdfPreviewArea.innerHTML = '';
        pdfSection.style.display = 'none';
        orderAlert.style.display = 'none';
        emptyState.style.display = 'block';
        updateImageCount();
        fileInput.value = '';
        
        showToast('所有图片已清空', 'success');
    }
}

function generatePreview() {
    if (uploadedImages.length === 0) {
        showToast('请先上传图片！', 'error');
        return;
    }
    
    pdfPreviewArea.innerHTML = '';
    pdfSection.style.display = 'block';
    
    const pageSize = pageSizeSelect.value;
    const margin = parseInt(marginInput.value) || 10;
    const orientation = getOrientation();
    const imageFit = imageFitSelect.value;
    
    // 根据页面大小设置预览尺寸
    let pageWidth, pageHeight;
    
    switch (pageSize) {
        case 'a4':
            pageWidth = 210;
            pageHeight = 297;
            break;
        case 'letter':
            pageWidth = 216;
            pageHeight = 279;
            break;
        case 'a3':
            pageWidth = 297;
            pageHeight = 420;
            break;
        case 'a5':
            pageWidth = 148;
            pageHeight = 210;
            break;
        case 'b5':
            pageWidth = 176;
            pageHeight = 250;
            break;
        case 'comic':
            pageWidth = 170;
            pageHeight = 260;
            break;
        default:
            pageWidth = 210;
            pageHeight = 297;
    }
    
    // 创建预览页面
    uploadedImages.forEach((img, index) => {
        const pageDiv = document.createElement('div');
        pageDiv.className = 'pdf-page';
        pageDiv.style.width = `${pageWidth / 2}px`;
        pageDiv.style.height = `${pageHeight / 2}px`;
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'page-content';
        contentDiv.style.backgroundImage = `url(${img.src})`;
        contentDiv.style.margin = `${margin / 2}px`;
        
        // 根据图片适配方式设置背景大小
        if (imageFit === 'contain') {
            contentDiv.style.backgroundSize = 'contain';
        } else if (imageFit === 'cover') {
            contentDiv.style.backgroundSize = 'cover';
        } else if (imageFit === 'fill') {
            contentDiv.style.backgroundSize = '100% 100%';
        } else if (imageFit === 'original') {
            contentDiv.style.backgroundSize = 'auto';
            contentDiv.style.backgroundPosition = 'center';
        }
        
        pageDiv.appendChild(contentDiv);
        pdfPreviewArea.appendChild(pageDiv);
    });
    
    // 滚动到预览区域
    pdfSection.scrollIntoView({ behavior: 'smooth' });
    
    showToast('预览已生成', 'success');
}

function getOrientation() {
    const selectedOrientation = orientationSelect.value;
    
    if (selectedOrientation === 'auto') {
        // 自动检测：如果图片宽度大于高度，使用横向，否则使用纵向
        if (uploadedImages.length > 0) {
            const img = new Image();
            img.src = uploadedImages[0].src;
            // 这是一个异步操作，但这里简化处理，默认使用纵向
            return img.width > img.height ? 'landscape' : 'portrait';
        }
        return 'portrait';
    }
    
    return selectedOrientation;
}

function generatePDF() {
    if (uploadedImages.length === 0) {
        showToast('请先上传图片！', 'error');
        return;
    }
    
    if (!isOrdered) {
        // 不再阻止生成，只是提示
        showToast('注意：图片顺序可能不正确，请检查预览', 'warning');
    }
    
    const pageSize = pageSizeSelect.value;
    const margin = parseInt(marginInput.value) || 10;
    const orientation = getOrientation();
    const imageFit = imageFitSelect.value;
    const quality = parseInt(qualityInput.value) || 90;
    const filename = filenameInput.value || '漫画';
    
    // 重置取消标志
    currentProcessCanceled = false;
    
    // 显示进度条
    showProgress(0, '准备生成PDF...');
    
    if (pdfWorker && window.Worker) {
        // 使用Web Worker生成PDF
        const imageDataUrls = uploadedImages.map(img => img.src);
        pdfWorker.postMessage({
            images: imageDataUrls,
            pageSize: pageSize,
            margin: margin,
            orientation: orientation,
            imageFit: imageFit,
            quality: quality,
            filename: filename
        });
    } else {
        // 在主线程生成PDF
        generatePDFInMainThread(pageSize, margin, orientation, imageFit, quality, filename);
    }
}

function generatePDFInMainThread(pageSize, margin, orientation, imageFit, quality, filename) {
    const { jsPDF } = window.jspdf;
    
    // 初始化jsPDF实例
    const doc = new jsPDF({
        orientation: orientation,
        unit: 'mm',
        format: pageSize
    });
    
    // 设置页边距
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const availableWidth = pageWidth - 2 * margin;
    const availableHeight = pageHeight - 2 * margin;
    
    // 处理每张图片
    let processed = 0;
    
    const processNextImage = () => {
        if (currentProcessCanceled) {
            hideProgress();
            return;
        }
        
        if (processed >= uploadedImages.length) {
            // 所有图片处理完成
            doc.save(`${filename}.pdf`);
            hideProgress();
            showToast('PDF生成成功！', 'success');
            return;
        }
        
        const imgData = uploadedImages[processed].src;
        const img = new Image();
        img.src = imgData;
        
        img.onload = () => {
            // 计算图片缩放比例和位置
            let x, y, width, height;
            
            if (imageFit === 'contain') {
                // 适应页面，保持宽高比
                const imgAspectRatio = img.width / img.height;
                const availableAspectRatio = availableWidth / availableHeight;
                
                if (imgAspectRatio > availableAspectRatio) {
                    // 图片更宽，按宽度缩放
                    width = availableWidth;
                    height = availableWidth / imgAspectRatio;
                    x = margin;
                    y = margin + (availableHeight - height) / 2;
                } else {
                    // 图片更高，按高度缩放
                    height = availableHeight;
                    width = availableHeight * imgAspectRatio;
                    x = margin + (availableWidth - width) / 2;
                    y = margin;
                }
            } else if (imageFit === 'cover') {
                // 填充页面，保持宽高比
                const imgAspectRatio = img.width / img.height;
                const availableAspectRatio = availableWidth / availableHeight;
                
                if (imgAspectRatio > availableAspectRatio) {
                    // 图片更宽，按高度缩放
                    height = availableHeight;
                    width = availableHeight * imgAspectRatio;
                    x = margin - (width - availableWidth) / 2;
                    y = margin;
                } else {
                    // 图片更高，按宽度缩放
                    width = availableWidth;
                    height = availableWidth / imgAspectRatio;
                    x = margin;
                    y = margin - (height - availableHeight) / 2;
                }
            } else if (imageFit === 'fill') {
                // 拉伸填充
                width = availableWidth;
                height = availableHeight;
                x = margin;
                y = margin;
            } else if (imageFit === 'original') {
                // 原始大小，居中显示
                width = img.width * 0.264583; // 将像素转换为毫米 (1px = 0.264583mm)
                height = img.height * 0.264583;
                x = margin + (availableWidth - width) / 2;
                y = margin + (availableHeight - height) / 2;
            }
            
            // 将图片添加到PDF中
            doc.addImage(imgData, 'JPEG', x, y, width, height, `img${processed}`, 'MEDIUM');
            
            // 更新进度
            processed++;
            showProgress((processed / uploadedImages.length) * 100, `正在处理第 ${processed} / ${uploadedImages.length} 张图片...`);
            
            // 如果不是最后一张图片，添加新页
            if (processed < uploadedImages.length) {
                doc.addPage();
            }
            
            // 继续处理下一张图片（使用setTimeout避免阻塞UI）
            setTimeout(processNextImage, 0);
        };
        
        img.onerror = () => {
            // 图片加载失败，跳过这张图片
            processed++;
            showProgress((processed / uploadedImages.length) * 100, `跳过无法加载的图片: ${uploadedImages[processed-1].name}`);
            
            if (processed < uploadedImages.length) {
                setTimeout(processNextImage, 0);
            } else {
                doc.save(`${filename}.pdf`);
                hideProgress();
                showToast('PDF生成完成！（部分图片加载失败）', 'warning');
            }
        };
    };
    
    // 开始处理
    processNextImage();
}

function handleWorkerMessage(event) {
    if (event.data.type === 'progress') {
        // 更新进度
        showProgress(event.data.value, event.data.message || '处理中...');
    } else if (event.data.type === 'result') {
        // 生成完成，下载PDF
        const blob = new Blob([event.data.pdf], { type: 'application/pdf' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = event.data.filename || '漫画.pdf';
        link.click();
        
        // 隐藏进度条
        hideProgress();
        showToast('PDF生成成功！', 'success');
    } else if (event.data.type === 'error') {
        // 处理错误
        showToast('生成PDF时出错: ' + event.data.message, 'error');
        hideProgress();
    }
}

function showProgress(percent, message) {
    progressContainer.style.display = 'flex';
    progressBar.style.width = percent + '%';
    progressText.textContent = `处理中... ${Math.round(percent)}%`;
    if (message) {
        progressDetail.textContent = message;
    }
}

function hideProgress() {
    progressContainer.style.display = 'none';
}

function showToast(message, type = 'info') {
    toast.textContent = message;
    toast.className = 'toast show';
    
    if (type === 'success') {
        toast.classList.add('success');
    } else if (type === 'error') {
        toast.classList.add('error');
    } else if (type === 'warning') {
        toast.classList.add('warning');
    }
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

function saveSettings() {
    const settings = {
        pageSize: pageSizeSelect.value,
        margin: marginInput.value,
        orientation: orientationSelect.value,
        imageFit: imageFitSelect.value,
        quality: qualityInput.value,
        filename: filenameInput.value
    };
    
    localStorage.setItem('pdfSettings', JSON.stringify(settings));
}

function loadSettings() {
    const savedSettings = localStorage.getItem('pdfSettings');
    
    if (savedSettings) {
        try {
            const settings = JSON.parse(savedSettings);
            pageSizeSelect.value = settings.pageSize || 'a4';
            marginInput.value = settings.margin || 10;
            marginRange.value = settings.margin || 10;
            orientationSelect.value = settings.orientation || 'portrait';
            imageFitSelect.value = settings.imageFit || 'contain';
            qualityInput.value = settings.quality || 90;
            qualityRange.value = settings.quality || 90;
            filenameInput.value = settings.filename || '漫画';
        } catch (e) {
            console.error('Failed to load settings:', e);
        }
    }
}

// 错误处理
window.addEventListener('error', (e) => {
    console.error('发生错误:', e.error);
    showToast('发生错误: ' + e.error.message, 'error');
    hideProgress();
});

// 处理未处理的Promise拒绝
window.addEventListener('unhandledrejection', (e) => {
    console.error('未处理的Promise拒绝:', e.reason);
    showToast('发生错误: ' + e.reason.message, 'error');
    hideProgress();
});
