/**
 * Taiwan Universities Study Abroad Race - D3.js App
 * A premium interactive dynamic bar chart race visualizing student exchange data.
 */

// --- Constants & Configuration ---
const regions = ['歐洲', '大陸地區', '東協', '其他亞洲地區', '北美洲', '港澳', '非洲', '中南美洲', '南亞'];
const programs = ['學士班(日間)', '博士班', '碩士班(日間)', '五專'];

// --- Application State ---
let rawData = [];
let semesters = []; // Format: ["105-1", "105-2", ...]
let currentIndex = 0;
let activeMetric = 'total_students';
let barCount = 10;
let colorTheme = 'density'; // Default: 面量風格 density
let isPlaying = false;
let speed = 1400; // transition duration in ms
let playTimer = null;
let activeChartType = 'bar'; // 'bar' | 'tree' | 'map'
let worldMapData = null;

// Filters
const filters = {
    public: true,
    private: true,
    univ: true,
    tech: true
};
let searchQuery = "";

// --- D3 SVG Set Up ---
const chartContainer = d3.select("#chart-container");
const margin = { top: 40, right: 90, bottom: 20, left: 190 };
const getMarginLeft = (w) => w < 400 ? 100 : (w < 600 ? 120 : 190);
let width = chartContainer.node().clientWidth;
const height = 600;

const svg = chartContainer.append("svg")
    .attr("width", "100%")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("height", `${height}px`)
    .style("display", "block");

// Strict palette of desaturated professional tones for Geometric Flat Design
const professionalColors = [
    '#2b4c7e', // Navy Blue
    '#cfa135', // Mustard Yellow
    '#4a7c7a', // Teal
    '#7d669e', // Soft Purple
    '#566573', // Slate Grey
    '#b07a7e', // Soft Rose
    '#7e8c69', // Olive Green
    '#b36a5e', // Terracotta
    '#c29468', // Warm Ochre
    '#6c8c7c'  // Soft Sage
];

// Unique color scale for each school using professional tones
const schoolColorScale = d3.scaleOrdinal(professionalColors);

// Create static drawing groups
const gridG = svg.append("g").attr("class", "grid-line");
const xAxisG = svg.append("g").attr("class", "axis-line").attr("transform", `translate(0, ${margin.top})`);
const mapG = svg.append("g").attr("class", "map-group").style("display", "none");
const lineG = svg.append("g").attr("class", "line-group").style("display", "none");
const barsG = svg.append("g").attr("class", "bars-group");
const treeG = svg.append("g").attr("class", "tree-group");

// Tooltip setup
const tooltip = d3.select("body").append("div")
    .attr("class", "d3-tooltip")
    .style("opacity", 0);

// --- Load Data & Initialize ---
Promise.all([
    d3.csv("aggregated_exchange_data.csv"),
    d3.json("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json")
]).then(([data, worldData]) => {
    // Parse numeric fields
    data.forEach(d => {
        d.year = +d.year;
        d.semester = +d.semester;
        d.long_m = +d.long_m;
        d.long_f = +d.long_f;
        d.short_m = +d.short_m;
        d.short_f = +d.short_f;
    });

    rawData = data;
    worldMapData = topojson.feature(worldData, worldData.objects.countries).features;

    // Get sorted unique semesters
    const semSet = new Set(data.map(d => `${d.year}-${d.semester}`));
    semesters = Array.from(semSet).sort((a, b) => {
        const pa = a.split("-").map(Number);
        const pb = b.split("-").map(Number);
        return pa[0] !== pb[0] ? pa[0] - pb[0] : pa[1] - pb[1];
    });

    // Initialize time scrubber
    const scrubber = d3.select("#time-scrubber");
    scrubber.attr("max", semesters.length - 1);
    scrubber.property("value", 0);

    // Hide Loading Spinner
    d3.select("#loading-spinner").style("opacity", 0).style("pointer-events", "none");

    // Run GSAP entrance animation
    runEntranceAnimation();

    // Initialize Event Listeners
    initEventListeners();

    // Initialize Query Summary Text
    updateQuerySummary();

    // Render Initial Frame
    renderFrame(0, 0); // No transition for first frame
}).catch(err => {
    console.error("Error loading CSV file:", err);
    chartContainer.append("p")
        .style("color", "#ef4444")
        .style("padding", "2rem")
        .text("載入 CSV 數據失敗，請確認檔案位置與網頁服務是否正常啟動。");
});

// --- Query State Summary Helper ---
function getActiveQueryState() {
    const publicActive = d3.select("#filter-public").property("checked");
    const privateActive = d3.select("#filter-private").property("checked");
    const univActive = d3.select("#filter-univ").property("checked");
    const techActive = d3.select("#filter-tech").property("checked");
    
    const maleActive = d3.select("#filter-male").property("checked");
    const femaleActive = d3.select("#filter-female").property("checked");
    
    const longActive = d3.select("#filter-long").property("checked");
    const shortActive = d3.select("#filter-short").property("checked");
    
    const checkedRegions = new Set();
    d3.selectAll("#region-checkboxes input").each(function() {
        if (this.checked) checkedRegions.add(this.value);
    });
    
    const checkedProgs = new Set();
    d3.selectAll("#prog-checkboxes input").each(function() {
        if (this.checked) checkedProgs.add(this.value);
    });
    
    return {
        publicActive,
        privateActive,
        univActive,
        techActive,
        maleActive,
        femaleActive,
        longActive,
        shortActive,
        checkedRegions,
        checkedProgs
    };
}

function updateQuerySummary() {
    const q = getActiveQueryState();
    let parts = [];
    
    // Establishment
    if (q.publicActive && !q.privateActive) parts.push("公立");
    else if (!q.publicActive && q.privateActive) parts.push("私立");
    else if (!q.publicActive && !q.privateActive) parts.push("無學校");
    
    // School Type
    if (q.univActive && !q.techActive) parts.push("一般大");
    else if (!q.univActive && q.techActive) parts.push("技專");
    
    // Gender
    if (q.maleActive && !q.femaleActive) parts.push("男性");
    else if (!q.maleActive && q.femaleActive) parts.push("女性");
    else if (!q.maleActive && !q.femaleActive) parts.push("無性別");
    
    // Duration
    if (q.longActive && !q.shortActive) parts.push("長期");
    else if (!q.longActive && q.shortActive) parts.push("短期");
    else if (!q.longActive && !q.shortActive) parts.push("無時長");
    
    // Regions
    if (q.checkedRegions.size === regions.length) {
        parts.push("所有地區");
    } else if (q.checkedRegions.size === 0) {
        parts.push("無地區");
    } else {
        parts.push(`${q.checkedRegions.size}個區域`);
    }
    
    // Programs
    if (q.checkedProgs.size === programs.length) {
        parts.push("所有學制");
    } else if (q.checkedProgs.size === 0) {
        parts.push("無學制");
    } else {
        parts.push(`${q.checkedProgs.size}種學制`);
    }
    
    const summaryStr = parts.join(" · ");
    d3.select("#query-summary-text").text(summaryStr);
}

// --- Event Listeners Setup ---
function initEventListeners() {
    // Toggle dropdown trigger
    const wrapper = d3.select(".query-dropdown-wrapper");
    const panel = d3.select("#query-dropdown-panel");
    const trigger = d3.select("#query-dropdown-trigger");
    
    trigger.on("click", function(event) {
        event.stopPropagation();
        const isOpen = wrapper.classed("open");
        if (isOpen) {
            closeDropdown();
        } else {
            openDropdown();
        }
    });

    panel.on("click", function(event) {
        event.stopPropagation();
    });

    d3.select(document).on("click", function() {
        closeDropdown();
    });

    function openDropdown() {
        if (wrapper.classed("open")) return;
        wrapper.classed("open", true);
        gsap.killTweensOf(panel.node());
        gsap.set(panel.node(), { display: "block", opacity: 0, y: -10 });
        gsap.to(panel.node(), { opacity: 1, y: 0, duration: 0.25, ease: "power2.out" });
    }

    function closeDropdown() {
        if (!wrapper.classed("open")) return;
        wrapper.classed("open", false);
        gsap.killTweensOf(panel.node());
        gsap.to(panel.node(), { 
            opacity: 0, 
            y: -10, 
            duration: 0.2, 
            ease: "power2.in", 
            onComplete: () => {
                panel.style("display", "none");
            } 
        });
    }

    // Select-all / clear-all buttons inside dropdown
    d3.select("#btn-select-all-regions").on("click", function(event) {
        event.stopPropagation();
        d3.selectAll("#region-checkboxes input").property("checked", true);
        updateQuerySummary();
        renderFrame(currentIndex, 500);
    });

    d3.select("#btn-clear-regions").on("click", function(event) {
        event.stopPropagation();
        d3.selectAll("#region-checkboxes input").property("checked", false);
        updateQuerySummary();
        renderFrame(currentIndex, 500);
    });

    d3.select("#btn-select-all-progs").on("click", function(event) {
        event.stopPropagation();
        d3.selectAll("#prog-checkboxes input").property("checked", true);
        updateQuerySummary();
        renderFrame(currentIndex, 500);
    });

    d3.select("#btn-clear-progs").on("click", function(event) {
        event.stopPropagation();
        d3.selectAll("#prog-checkboxes input").property("checked", false);
        updateQuerySummary();
        renderFrame(currentIndex, 500);
    });

    // Checkbox changes inside dropdown
    d3.selectAll(".dropdown-panel input[type='checkbox']").on("change", function() {
        // Synchronize standard filter state
        filters.public = d3.select("#filter-public").property("checked");
        filters.private = d3.select("#filter-private").property("checked");
        filters.univ = d3.select("#filter-univ").property("checked");
        filters.tech = d3.select("#filter-tech").property("checked");

        updateQuerySummary();
        renderFrame(currentIndex, 500);
    });


    // Bar Count Slider
    d3.select("#bar-count-slider").on("input", function() {
        barCount = +this.value;
        d3.select("#bar-count-val").text(barCount);
        renderFrame(currentIndex, 500);
    });

    // Color theme radio buttons
    d3.selectAll("input[name='color-theme']").on("change", function() {
        colorTheme = this.value;
        renderFrame(currentIndex, 300);
    });

    // Playback buttons
    d3.select("#btn-play-pause").on("click", togglePlay);

    // Speed Selection Buttons
    d3.selectAll(".speed-control .speed-btn").on("click", function() {
        d3.selectAll(".speed-control .speed-btn").classed("active", false);
        const btn = d3.select(this);
        btn.classed("active", true);
        speed = +btn.attr("data-speed");
        
        // If playing, reset interval to match new speed
        if (isPlaying) {
            pause();
            play();
        }
    });

    // Time Scrubber (drag progress bar)
    d3.select("#time-scrubber").on("input", function() {
        if (isPlaying) pause();
        currentIndex = +this.value;
        renderFrame(currentIndex, 250); // fast transition when scrubbing
    });

    // School Search Bar
    d3.select("#school-search").on("input", function() {
        searchQuery = this.value.trim();
        d3.select("#search-clear").style("display", searchQuery ? "block" : "none");
        
        // Instantly highlight matching bars on current frame
        highlightSearchedBars();
    });

    d3.select("#search-clear").on("click", function() {
        d3.select("#school-search").property("value", "");
        searchQuery = "";
        d3.select(this).style("display", "none");
        highlightSearchedBars();
    });

    // Chart type selector buttons
    d3.select("#btn-show-bar").on("click", function() {
        if (activeChartType === 'bar') return;
        d3.select("#btn-show-bar").classed("active", true);
        d3.select("#btn-show-tree").classed("active", false);
        d3.select("#btn-show-map").classed("active", false);
        d3.select("#btn-show-line").classed("active", false);
        d3.select("#bar-count-control-group").style("display", "block");
        activeChartType = 'bar';

        // GSAP Chart Cross-fade transition
        const tl = gsap.timeline();
        tl.to([treeG.node(), mapG.node(), lineG.node()], { opacity: 0, duration: 0.3, onComplete: () => {
            treeG.selectAll(".tree-leaf").remove();
            mapG.selectAll(".country-path").remove();
            lineG.selectAll("*").remove();
            gsap.set(treeG.node(), { opacity: 1 });
            gsap.set(mapG.node(), { opacity: 1 });
            gsap.set(lineG.node(), { opacity: 1 });
            d3.select(mapG.node()).style("display", "none");
            d3.select(lineG.node()).style("display", "none");
        }});
        
        d3.select(gridG.node()).style("display", "block").style("opacity", 0);
        d3.select(xAxisG.node()).style("display", "block").style("opacity", 0);
        d3.select(barsG.node()).style("opacity", 0);
        
        renderFrame(currentIndex, 0); // draw bars instantly
        
        tl.to([gridG.node(), xAxisG.node(), barsG.node()], { opacity: 1, duration: 0.4, stagger: 0.08 });
    });

    d3.select("#btn-show-tree").on("click", function() {
        if (activeChartType === 'tree') return;
        d3.select("#btn-show-tree").classed("active", true);
        d3.select("#btn-show-bar").classed("active", false);
        d3.select("#btn-show-map").classed("active", false);
        d3.select("#btn-show-line").classed("active", false);
        d3.select("#bar-count-control-group").style("display", "none");
        activeChartType = 'tree';

        // GSAP Chart Cross-fade transition
        const tl = gsap.timeline();
        tl.to([barsG.node(), gridG.node(), xAxisG.node(), mapG.node(), lineG.node()], { opacity: 0, duration: 0.3, onComplete: () => {
            barsG.selectAll(".bar-group").remove();
            mapG.selectAll(".country-path").remove();
            lineG.selectAll("*").remove();
            d3.select(gridG.node()).style("display", "none");
            d3.select(xAxisG.node()).style("display", "none");
            d3.select(mapG.node()).style("display", "none");
            d3.select(lineG.node()).style("display", "none");
            gsap.set(barsG.node(), { opacity: 1 });
            gsap.set(gridG.node(), { opacity: 1 });
            gsap.set(xAxisG.node(), { opacity: 1 });
            gsap.set(mapG.node(), { opacity: 1 });
            gsap.set(lineG.node(), { opacity: 1 });
        }});
        
        d3.select(treeG.node()).style("opacity", 0).style("display", "block");
        renderFrame(currentIndex, 0); // draw tree instantly
        
        tl.to(treeG.node(), { opacity: 1, duration: 0.4 });
    });

    d3.select("#btn-show-map").on("click", function() {
        if (activeChartType === 'map') return;
        d3.select("#btn-show-map").classed("active", true);
        d3.select("#btn-show-bar").classed("active", false);
        d3.select("#btn-show-tree").classed("active", false);
        d3.select("#btn-show-line").classed("active", false);
        d3.select("#bar-count-control-group").style("display", "none");
        activeChartType = 'map';

        // GSAP Chart Cross-fade transition
        const tl = gsap.timeline();
        tl.to([barsG.node(), gridG.node(), xAxisG.node(), treeG.node(), lineG.node()], { opacity: 0, duration: 0.3, onComplete: () => {
            barsG.selectAll(".bar-group").remove();
            treeG.selectAll(".tree-leaf").remove();
            lineG.selectAll("*").remove();
            d3.select(gridG.node()).style("display", "none");
            d3.select(xAxisG.node()).style("display", "none");
            d3.select(lineG.node()).style("display", "none");
            gsap.set(barsG.node(), { opacity: 1 });
            gsap.set(gridG.node(), { opacity: 1 });
            gsap.set(xAxisG.node(), { opacity: 1 });
            gsap.set(treeG.node(), { opacity: 1 });
            gsap.set(lineG.node(), { opacity: 1 });
        }});
        
        d3.select(mapG.node()).style("opacity", 0).style("display", "block");
        renderFrame(currentIndex, 0); // draw map instantly
        
        tl.to(mapG.node(), { opacity: 1, duration: 0.4 });
    });

    d3.select("#btn-show-line").on("click", function() {
        if (activeChartType === 'line') return;
        d3.select("#btn-show-line").classed("active", true);
        d3.select("#btn-show-bar").classed("active", false);
        d3.select("#btn-show-tree").classed("active", false);
        d3.select("#btn-show-map").classed("active", false);
        d3.select("#bar-count-control-group").style("display", "none");
        activeChartType = 'line';

        const tl = gsap.timeline();
        tl.to([barsG.node(), gridG.node(), xAxisG.node(), treeG.node(), mapG.node()], { opacity: 0, duration: 0.3, onComplete: () => {
            barsG.selectAll(".bar-group").remove();
            treeG.selectAll(".tree-leaf").remove();
            mapG.selectAll(".country-path").remove();
            d3.select(gridG.node()).style("display", "none");
            d3.select(xAxisG.node()).style("display", "none");
            d3.select(mapG.node()).style("display", "none");
            gsap.set(barsG.node(), { opacity: 1 });
            gsap.set(gridG.node(), { opacity: 1 });
            gsap.set(xAxisG.node(), { opacity: 1 });
            gsap.set(treeG.node(), { opacity: 1 });
            gsap.set(mapG.node(), { opacity: 1 });
        }});
        
        d3.select(lineG.node()).style("opacity", 0).style("display", "block");
        renderFrame(currentIndex, 0);
        
        tl.to(lineG.node(), { opacity: 1, duration: 0.4 });
    });

    // Theme Toggle Button with GSAP rotation and scale animation
    d3.select("#theme-toggle").on("click", function() {
        // Add smooth transition class for theme switcher
        document.body.classList.add("theme-transitioning");

        const isLight = document.body.classList.toggle("light-theme");
        const currentIcon = isLight ? ".icon-sun" : ".icon-moon";
        const nextIcon = isLight ? ".icon-moon" : ".icon-sun";
        
        gsap.timeline()
            .to(currentIcon, { rotate: 90, scale: 0, opacity: 0, duration: 0.2, onComplete: () => {
                d3.select(currentIcon).style("display", "none");
                d3.select(nextIcon).style("display", "block");
                gsap.set(nextIcon, { scale: 0, opacity: 0, rotate: -90 });
            }})
            .to(nextIcon, { rotate: 0, scale: 1, opacity: 1, duration: 0.2 });

        // Clean up transition class after completion
        setTimeout(() => {
            document.body.classList.remove("theme-transitioning");
        }, 1300);
    });

    // Handle Window Resize
    window.addEventListener("resize", debounce(() => {
        width = chartContainer.node().clientWidth;
        svg.attr("viewBox", `0 0 ${width} ${height}`);
        renderFrame(currentIndex, 0); // redraw instantly
    }, 150));
}

function processSemesterData(semesterKey) {
    const parts = semesterKey.split("-");
    const yr = +parts[0];
    const sem = +parts[1];

    const q = getActiveQueryState();
    
    // Sum helpers based on checked gender & duration
    const sumLongM = q.maleActive && q.longActive;
    const sumLongF = q.femaleActive && q.longActive;
    const sumShortM = q.maleActive && q.shortActive;
    const sumShortF = q.femaleActive && q.shortActive;

    // Filter current semester and dimensions
    let filtered = rawData.filter(d => {
        if (d.year !== yr || d.semester !== sem) return false;
        
        // Establishment (Public/Private)
        if (d.public_private === '公立' && !q.publicActive) return false;
        if (d.public_private === '私立' && !q.privateActive) return false;
        
        // School Type (Univ/Tech)
        if (d.school_type === '一般大學' && !q.univActive) return false;
        if (d.school_type === '技專校院' && !q.techActive) return false;
        
        // Region
        if (!q.checkedRegions.has(d.region)) return false;
        
        // Program
        if (!q.checkedProgs.has(d.program)) return false;
        
        return true;
    });

    // Group by school name and sum values
    const schoolMap = new Map();
    filtered.forEach(d => {
        const cleanName = d.school
            .replace(/^.*學校財團法人/, '')
            .replace(/^.*財團法人私立/, '')
            .replace(/^.*財團法人/, '');
            
        let item = schoolMap.get(cleanName);
        if (!item) {
            item = {
                name: cleanName,
                value: 0,
                total_students: 0,
                long_term: 0,
                short_term: 0,
                male_students: 0,
                female_students: 0,
                設立別: d.public_private,
                學校類別: d.school_type,
                rawRows: []
            };
            schoolMap.set(cleanName, item);
        }
        
        // Calculate dynamic value for this row based on gender and duration checkboxes
        let val = 0;
        if (sumLongM) val += d.long_m;
        if (sumLongF) val += d.long_f;
        if (sumShortM) val += d.short_m;
        if (sumShortF) val += d.short_f;
        
        item.value += val;
        item.total_students += (d.long_m + d.long_f + d.short_m + d.short_f);
        item.long_term += (d.long_m + d.long_f);
        item.short_term += (d.short_m + d.short_f);
        item.male_students += (d.long_m + d.short_m);
        item.female_students += (d.long_f + d.short_f);
        item.rawRows.push(d);
    });
    
    let mapped = Array.from(schoolMap.values());

    // Sort descending by calculated value
    mapped.sort((a, b) => b.value - a.value);

    // Assign rank
    mapped.forEach((d, i) => {
        d.rank = i;
    });

    return mapped;
}

// --- Data Processor for Choropleth Map (Grouped by Country) ---
function processCountryData(semesterKey) {
    const parts = semesterKey.split("-");
    const yr = +parts[0];
    const sem = +parts[1];

    const q = getActiveQueryState();
    
    // Sum helpers based on checked gender & duration
    const sumLongM = q.maleActive && q.longActive;
    const sumLongF = q.femaleActive && q.longActive;
    const sumShortM = q.maleActive && q.shortActive;
    const sumShortF = q.femaleActive && q.shortActive;

    // Filter current semester and dimensions
    let filtered = rawData.filter(d => {
        if (d.year !== yr || d.semester !== sem) return false;
        
        // Establishment (Public/Private)
        if (d.public_private === '公立' && !q.publicActive) return false;
        if (d.public_private === '私立' && !q.privateActive) return false;
        
        // School Type (Univ/Tech)
        if (d.school_type === '一般大學' && !q.univActive) return false;
        if (d.school_type === '技專校院' && !q.techActive) return false;
        
        // Region
        if (!q.checkedRegions.has(d.region)) return false;
        
        // Program
        if (!q.checkedProgs.has(d.program)) return false;
        
        return true;
    });

    // Group by country_en
    const countryMap = new Map();
    filtered.forEach(d => {
        const cname = d.country_en;
        if (!cname || cname === 'Unknown') return;
        
        let item = countryMap.get(cname);
        if (!item) {
            item = { 
                name: cname, 
                value: 0,
                total_students: 0,
                long_term: 0,
                short_term: 0,
                male_students: 0,
                female_students: 0,
                rawRows: []
            };
            countryMap.set(cname, item);
        }
        
        let val = 0;
        if (sumLongM) val += d.long_m;
        if (sumLongF) val += d.long_f;
        if (sumShortM) val += d.short_m;
        if (sumShortF) val += d.short_f;
        
        item.value += val;
        item.total_students += (d.long_m + d.long_f + d.short_m + d.short_f);
        item.long_term += (d.long_m + d.long_f);
        item.short_term += (d.short_m + d.short_f);
        item.male_students += (d.long_m + d.short_m);
        item.female_students += (d.long_f + d.short_f);
        item.rawRows.push(d);
    });
    
    return countryMap;
}

// --- Data Processor for Line Chart (Trend over all semesters) ---
function processTrendData() {
    const q = getActiveQueryState();
    
    const sumLongM = q.maleActive && q.longActive;
    const sumLongF = q.femaleActive && q.longActive;
    const sumShortM = q.maleActive && q.shortActive;
    const sumShortF = q.femaleActive && q.shortActive;

    const trendData = semesters.map((semKey, idx) => {
        const parts = semKey.split("-");
        const yr = +parts[0];
        const sem = +parts[1];

        let val = 0;
        rawData.forEach(d => {
            if (d.year !== yr || d.semester !== sem) return;
            if (d.public_private === '公立' && !q.publicActive) return;
            if (d.public_private === '私立' && !q.privateActive) return;
            if (d.school_type === '一般大學' && !q.univActive) return;
            if (d.school_type === '技專校院' && !q.techActive) return;
            if (!q.checkedRegions.has(d.region)) return;
            if (!q.checkedProgs.has(d.program)) return;

            if (sumLongM) val += d.long_m;
            if (sumLongF) val += d.long_f;
            if (sumShortM) val += d.short_m;
            if (sumShortF) val += d.short_f;
        });

        return { index: idx, semester: semKey, value: val };
    });

    return trendData;
}

// --- Chart Rendering ---
function renderFrame(index, duration = 1200) {
    if (!semesters.length) return;
    
    currentIndex = index;
    const currentSem = semesters[currentIndex];
    
    // Process current frame data
    const allRankedData = processSemesterData(currentSem);
    
    // Update Total Students Metric Overlay
    const totalSemVal = d3.sum(allRankedData, d => d.value) || 0;
    d3.select("#total-students-count").text(d3.format(",d")(totalSemVal));
    
    const visibleData = allRankedData.slice(0, barCount);
    
    // Update Watermark & Control Info
    const parts = currentSem.split("-");
    d3.select("#watermark-year").html(`${parts[0]}<span id="watermark-semester">第 ${parts[1]} 學期</span>`);
    d3.select("#current-time-display").text(`${parts[0]} 學年度 第 ${parts[1]} 學期`);
    d3.select("#time-scrubber").property("value", currentIndex);

    // Get maximum value for X scale
    const maxVal = (d3.max(visibleData, d => d.value) || 1) * 1.08;

    // Dynamic left margin based on container width
    const currentMarginLeft = getMarginLeft(width);

    // --- Update Dynamic Legend ---
    updateLegend();

    if (activeChartType === 'line') {
        renderLineChart(processTrendData(), currentIndex, duration);
    } else if (activeChartType === 'map') {
        renderChoroplethMap(processCountryData(currentSem), duration);
    } else if (activeChartType === 'bar') {
        // Hide Treemap nodes
        treeG.selectAll(".tree-leaf").remove();
        
        // Show Grid & X Axis
        gridG.style("display", "block");
        xAxisG.style("display", "block");

        // --- Scales ---
        const x = d3.scaleLinear()
            .domain([0, maxVal])
            .range([currentMarginLeft, width - margin.right]);

        const y = d3.scaleBand()
            .domain(d3.range(barCount))
            .range([margin.top, height - margin.bottom])
            .padding(0.16);

        // --- Draw Grid & X Axis ---
        gridG.transition()
            .duration(duration)
            .ease(d3.easeLinear)
            .call(d3.axisTop(x)
                .ticks(width / 120)
                .tickSize(-height + margin.top + margin.bottom)
                .tickFormat("")
            );

        xAxisG.transition()
            .duration(duration)
            .ease(d3.easeLinear)
            .call(d3.axisTop(x)
                .ticks(width / 120)
                .tickFormat(d3.format(",d"))
            );

        // --- Data Bind Bars ---
        const bar = barsG.selectAll(".bar-group")
            .data(visibleData, d => d.name);

        // 1. ENTER new bars
        const barEnter = bar.enter().append("g")
            .attr("class", "bar-group")
            .attr("transform", `translate(0, ${height})`) // start from bottom
            .style("opacity", 0);

        barEnter.append("rect")
            .attr("class", "bar-rect")
            .attr("x", currentMarginLeft)
            .attr("height", y.bandwidth())
            .attr("width", 0) // start with width 0
            .on("mouseover", showTooltip)
            .on("mousemove", moveTooltip)
            .on("mouseout", hideTooltip);

        // School Name Label
        barEnter.append("text")
            .attr("class", "bar-label")
            .attr("x", currentMarginLeft - 8)
            .attr("dy", "0.35em")
            .text(d => d.name);

        // Counting value label
        barEnter.append("text")
            .attr("class", "bar-value")
            .attr("dy", "0.35em")
            .text(0);

        // Sub-tag (Public/Private, Uni/Tech)
        barEnter.append("text")
            .attr("class", "bar-category-label")
            .attr("x", currentMarginLeft - 8)
            .text(d => `${d.設立別}·${d.學校類別.substring(0, 2)}`);

        // 2. UPDATE existing & entering bars
        const barUpdate = bar.merge(barEnter);

        barUpdate.transition()
            .duration(duration)
            .ease(d3.easeLinear)
            .attr("transform", d => `translate(0, ${y(d.rank)})`)
            .style("opacity", 1);

        barUpdate.select(".bar-rect")
            .attr("class", d => {
                let cls = "bar-rect";
                if (searchQuery && d.name.includes(searchQuery)) {
                    cls += " highlighted";
                } else if (searchQuery) {
                    cls += " dimmed";
                }
                return cls;
            })
            .on("mouseover", showTooltip)
            .on("mousemove", moveTooltip)
            .on("mouseout", hideTooltip)
            .transition()
            .duration(duration)
            .ease(d3.easeLinear)
            .attr("x", currentMarginLeft)
            .attr("height", y.bandwidth())
            .attr("width", d => Math.max(0, x(d.value) - currentMarginLeft))
            .attr("fill", d => getFillColor(d, d3.max(visibleData, item => item.value)));

        barUpdate.select(".bar-label")
            .transition()
            .duration(duration)
            .ease(d3.easeLinear)
            .attr("x", currentMarginLeft - 8)
            .attr("y", y.bandwidth() / 2 - 2)
            .attr("font-size", () => {
                const baseSize = width < 500 ? 10 : 13;
                return `${Math.min(baseSize, y.bandwidth() * 0.4)}px`;
            });

        barUpdate.select(".bar-category-label")
            .transition()
            .duration(duration)
            .ease(d3.easeLinear)
            .attr("x", currentMarginLeft - 8)
            .attr("y", y.bandwidth() - 4)
            .attr("font-size", () => {
                const baseSize = width < 500 ? 7 : 9;
                return `${Math.min(baseSize, y.bandwidth() * 0.28)}px`;
            });

        barUpdate.select(".bar-value")
            .transition()
            .duration(duration)
            .ease(d3.easeLinear)
            .attr("x", d => x(d.value) + 8)
            .attr("y", y.bandwidth() / 2)
            .attr("font-size", () => {
                const baseSize = width < 500 ? 10 : 13;
                return `${Math.min(baseSize, y.bandwidth() * 0.45)}px`;
            })
            .tween("text", function(d) {
                const i = d3.interpolateNumber(parseFloat(this.textContent.replace(/,/g, "")) || 0, d.value);
                return function(t) {
                    this.textContent = d3.format(",d")(i(t));
                };
            });

        // 3. EXIT bars
        const barExit = bar.exit();
        barExit.classed("bar-group", false);

        barExit.transition()
            .duration(duration)
            .ease(d3.easeLinear)
            .attr("transform", `translate(0, ${height})`) // slide off bottom
            .style("opacity", 0)
            .remove();

        barExit.select(".bar-rect")
            .transition()
            .duration(duration)
            .ease(d3.easeLinear)
            .attr("width", 0);

    } else {
        // Hide Bar Chart Race nodes
        barsG.selectAll(".bar-group").remove();

        // Render Treemap
        renderTreemap(visibleData, duration);
    }

    // Update table ranking listing at bottom
    if (activeChartType === 'map') {
        const countryMap = processCountryData(currentSem);
        let countryArr = Array.from(countryMap.values()).filter(d => d.value > 0);
        countryArr.sort((a, b) => b.value - a.value);
        updateTable(countryArr, visibleData.length, 'map');
    } else {
        updateTable(allRankedData, visibleData.length, 'school');
    }
}

function renderTreemap(visibleData, duration) {
    gridG.style("display", "none");
    xAxisG.style("display", "none");

    if (!visibleData.length) {
        treeG.selectAll(".tree-leaf").remove();
        return;
    }

    // Build hierarchy
    const rootData = {
        name: "root",
        children: visibleData
    };

    const root = d3.hierarchy(rootData)
        .sum(d => d.value)
        .sort((a, b) => b.value - a.value);

    // Compute layout - note we use the margin boundaries to position the treemap
    const currentMarginLeft = getMarginLeft(width);
    const treemapWidth = width - margin.right - currentMarginLeft;
    const treemapHeight = height - margin.bottom - margin.top;

    d3.treemap()
        .tile(d3.treemapSquarify)
        .size([treemapWidth, treemapHeight])
        .padding(2)
        .round(true)
    (root);

    // Adjust each leaf's coordinates to be offset by currentMarginLeft and margin.top
    root.leaves().forEach(d => {
        d.x0 += currentMarginLeft;
        d.x1 += currentMarginLeft;
        d.y0 += margin.top;
        d.y1 += margin.top;
    });

    const leaf = treeG.selectAll(".tree-leaf")
        .data(root.leaves(), d => d.data.name);

    // 1. ENTER
    const leafEnter = leaf.enter().append("g")
        .attr("class", "tree-leaf")
        .attr("transform", d => `translate(${d.x0}, ${d.y0})`)
        .style("opacity", 0);

    // Clip path ID generator (Hash-based to handle Chinese characters and avoid collisions)
    const getClipId = d => {
        let hash = 0;
        const str = d.data.name;
        for (let i = 0; i < str.length; i++) {
            hash = str.charCodeAt(i) + ((hash << 5) - hash);
        }
        return `clip-${Math.abs(hash)}`;
    };

    leafEnter.append("clipPath")
        .attr("class", "tree-clip")
        .attr("id", getClipId)
      .append("rect")
        .attr("width", d => Math.max(0, d.x1 - d.x0))
        .attr("height", d => Math.max(0, d.y1 - d.y0));

    leafEnter.append("rect")
        .attr("class", "tree-leaf-rect")
        .attr("width", d => Math.max(0, d.x1 - d.x0))
        .attr("height", d => Math.max(0, d.y1 - d.y0))
        .attr("fill", d => getFillColor(d.data))
        .attr("fill-opacity", 1.0)
        .attr("rx", 0)
        .attr("ry", 0)
        .on("mouseover", (event, d) => showTooltip(event, d.data))
        .on("mousemove", moveTooltip)
        .on("mouseout", hideTooltip);

    leafEnter.append("text")
        .attr("class", "tree-leaf-text")
        .attr("clip-path", d => `url(#${getClipId(d)})`)
        .attr("x", 8)
        .attr("y", 20)
        .style("font-size", "12px")
        .style("font-weight", "600")
        .text(d => d.data.name);

    leafEnter.append("text")
        .attr("class", "tree-leaf-value")
        .attr("clip-path", d => `url(#${getClipId(d)})`)
        .attr("x", 8)
        .attr("y", 36)
        .style("font-size", "11px")
        .text(0);

    // 2. UPDATE
    const leafUpdate = leaf.merge(leafEnter);

    leafUpdate.transition()
        .duration(duration)
        .ease(d3.easeLinear)
        .attr("transform", d => `translate(${d.x0}, ${d.y0})`)
        .style("opacity", 1);

    leafUpdate.select("clipPath rect")
        .transition()
        .duration(duration)
        .ease(d3.easeLinear)
        .attr("width", d => Math.max(0, d.x1 - d.x0))
        .attr("height", d => Math.max(0, d.y1 - d.y0));

    leafUpdate.select(".tree-leaf-rect")
        .attr("class", d => {
            let cls = "tree-leaf-rect";
            if (searchQuery && d.data.name.includes(searchQuery)) {
                cls += " highlighted";
            } else if (searchQuery) {
                cls += " dimmed";
            }
            return cls;
        })
        .transition()
        .duration(duration)
        .ease(d3.easeLinear)
        .attr("width", d => Math.max(0, d.x1 - d.x0))
        .attr("height", d => Math.max(0, d.y1 - d.y0))
        .attr("fill", d => getFillColor(d.data, d3.max(root.leaves(), leaf => leaf.value)));

    // Responsive fonts and visibility controls
    leafUpdate.select(".tree-leaf-text")
        .style("display", d => (d.x1 - d.x0 > 55 && d.y1 - d.y0 > 25) ? "block" : "none")
        .text(d => d.data.name);

    leafUpdate.select(".tree-leaf-value")
        .style("display", d => (d.x1 - d.x0 > 55 && d.y1 - d.y0 > 40) ? "block" : "none")
        .transition()
        .duration(duration)
        .ease(d3.easeLinear)
        .tween("text", function(d) {
            const i = d3.interpolateNumber(parseFloat(this.textContent.replace(/,/g, "")) || 0, d.value);
            return function(t) {
                this.textContent = d3.format(",d")(i(t));
            };
        });

    // 3. EXIT
    const leafExit = leaf.exit();
    leafExit.classed("tree-leaf", false);
    leafExit.transition()
        .duration(duration)
        .ease(d3.easeLinear)
        .style("opacity", 0)
        .remove();
}


// --- Choropleth Map Renderer ---
let geoProjection = null;
let geoPathGenerator = null;

function renderChoroplethMap(countryDataMap, duration) {
    if (!worldMapData) return;

    if (!geoProjection) {
        geoProjection = d3.geoNaturalEarth1()
            .fitSize([width, height], {type: "FeatureCollection", features: worldMapData});
        geoPathGenerator = d3.geoPath().projection(geoProjection);
    } else {
        // Update projection if resized
        geoProjection.fitSize([width, height], {type: "FeatureCollection", features: worldMapData});
        geoPathGenerator = d3.geoPath().projection(geoProjection);
    }

    const maxVal = d3.max(Array.from(countryDataMap.values()), d => d.value) || 1;
    // Map max intensity carefully (avoid over-darkening everything)
    const colorScale = d3.scaleSequential(t => d3.interpolateBlues(0.3 + 0.7 * t)).domain([0, maxVal]);

    const path = mapG.selectAll(".country-path")
        .data(worldMapData, d => d.properties.name);

    // ENTER
    const pathEnter = path.enter().append("path")
        .attr("class", "country-path")
        .attr("d", geoPathGenerator)
        .attr("fill", "var(--empty-map-fill)");

    // UPDATE
    const pathUpdate = pathEnter.merge(path);
    
    const totalSemVal = d3.sum(Array.from(countryDataMap.values()), d => d.value) || 1;

    pathUpdate
        .on("mouseover", (event, d) => {
            const dataItem = countryDataMap.get(d.properties.name);
            showCountryTooltip(event, dataItem || { name: d.properties.name, total_students: 0, value: 0 }, totalSemVal);
        })
        .on("mousemove", moveTooltip)
        .on("mouseout", hideTooltip)
        .attr("d", geoPathGenerator) // redraw on resize
        .transition()
        .duration(duration)
        .ease(d3.easeLinear)
        .attr("fill", d => {
            const dataItem = countryDataMap.get(d.properties.name);
            const count = dataItem ? dataItem.value : 0;
            return count > 0 ? colorScale(count) : "var(--empty-map-fill)"; // if zero, use empty map fill
        });

    // Handle search highlight
    pathUpdate.attr("class", d => {
        let cls = "country-path";
        // If searched by name
        if (searchQuery && d.properties.name.toLowerCase().includes(searchQuery.toLowerCase())) {
            cls += " highlighted";
        } else if (searchQuery) {
            cls += " dimmed";
        }
        return cls;
    });

    // EXIT
    path.exit().remove();
}

// --- Trend Line Chart Renderer ---
function renderLineChart(trendData, currentIndex, duration) {
    // Scales
    const maxVal = (d3.max(trendData, d => d.value) || 1) * 1.1; // Add 10% padding
    
    // We use inner dimensions to pad from edges
    const innerMargin = { top: 60, right: 40, bottom: 50, left: 80 };
    const chartWidth = width - innerMargin.left - innerMargin.right;
    const chartHeight = height - innerMargin.top - innerMargin.bottom;

    const x = d3.scalePoint()
        .domain(trendData.map(d => d.semester))
        .range([innerMargin.left, width - innerMargin.right])
        .padding(0.5);

    const y = d3.scaleLinear()
        .domain([0, maxVal])
        .range([height - innerMargin.bottom, innerMargin.top]);

    // Line generator
    const lineGen = d3.line()
        .curve(d3.curveMonotoneX) // smooth curve
        .x(d => x(d.semester))
        .y(d => y(d.value));

    // Area generator for subtle gradient fill
    const areaGen = d3.area()
        .curve(d3.curveMonotoneX)
        .x(d => x(d.semester))
        .y0(height - innerMargin.bottom)
        .y1(d => y(d.value));

    // Axis groups
    let lineXAxis = lineG.select(".line-x-axis");
    if (lineXAxis.empty()) {
        lineXAxis = lineG.append("g")
            .attr("class", "axis-line line-x-axis")
            .attr("transform", `translate(0, ${height - innerMargin.bottom})`);
    }

    let lineYAxis = lineG.select(".line-y-axis");
    if (lineYAxis.empty()) {
        lineYAxis = lineG.append("g")
            .attr("class", "axis-line line-y-axis")
            .attr("transform", `translate(${innerMargin.left}, 0)`);
    }

    // Determine tick interval based on number of points to prevent overlap
    const tickInterval = Math.ceil(trendData.length / (width / 80));
    
    lineXAxis.transition().duration(duration).ease(d3.easeLinear)
        .call(d3.axisBottom(x).tickValues(x.domain().filter((d, i) => !(i % tickInterval))));
    
    lineYAxis.transition().duration(duration).ease(d3.easeLinear)
        .call(d3.axisLeft(y).ticks(6).tickFormat(d3.format(",d")).tickSize(-chartWidth));

    // Fix Y-axis grid lines
    lineYAxis.selectAll(".tick line")
        .attr("stroke", "var(--border-color)")
        .attr("stroke-width", "1px");

    // Path elements
    let areaPath = lineG.select(".trend-area");
    if (areaPath.empty()) {
        // Define gradient
        const defs = lineG.append("defs");
        const gradient = defs.append("linearGradient")
            .attr("id", "area-gradient")
            .attr("x1", "0%").attr("y1", "0%")
            .attr("x2", "0%").attr("y2", "100%");
        gradient.append("stop")
            .attr("offset", "0%")
            .attr("stop-color", "var(--accent)")
            .attr("stop-opacity", 0.3);
        gradient.append("stop")
            .attr("offset", "100%")
            .attr("stop-color", "var(--accent)")
            .attr("stop-opacity", 0);

        areaPath = lineG.append("path")
            .attr("class", "trend-area")
            .attr("fill", "url(#area-gradient)")
            .style("pointer-events", "none");
    }

    let linePath = lineG.select(".trend-line");
    if (linePath.empty()) {
        linePath = lineG.append("path")
            .attr("class", "trend-line")
            .attr("fill", "none")
            .attr("stroke", "var(--accent)")
            .attr("stroke-width", 3)
            .style("pointer-events", "none");
    }

    // Update Paths with transition
    areaPath.datum(trendData)
        .transition().duration(duration).ease(d3.easeLinear)
        .attr("d", areaGen);

    linePath.datum(trendData)
        .transition().duration(duration).ease(d3.easeLinear)
        .attr("d", lineGen);

    // Render Data Points (Dots)
    const dots = lineG.selectAll(".trend-dot")
        .data(trendData, d => d.semester);

    const dotsEnter = dots.enter().append("circle")
        .attr("class", "trend-dot")
        .attr("r", 5)
        .attr("fill", "var(--bg-surface)")
        .attr("stroke", "var(--accent)")
        .attr("stroke-width", 2)
        .attr("cx", d => x(d.semester))
        .attr("cy", d => y(d.value))
        .style("cursor", "pointer")
        .on("mouseover", (event, d) => {
            tooltip.transition().duration(200).style("opacity", 1);
            tooltip.html(`
                <strong>${d.semester}</strong><br/>
                <span style="font-family: var(--font-heading); font-size: 1.1em;">${d3.format(",")(d.value)} 人</span>
            `)
            .style("left", (event.pageX + 15) + "px")
            .style("top", (event.pageY - 15) + "px");
            
            d3.select(event.target).attr("r", 8).attr("fill", "var(--accent)");
        })
        .on("mouseout", (event, d) => {
            tooltip.transition().duration(200).style("opacity", 0);
            d3.select(event.target).attr("r", 5).attr("fill", "var(--bg-surface)");
        });

    dots.merge(dotsEnter)
        .transition().duration(duration).ease(d3.easeLinear)
        .attr("cx", d => x(d.semester))
        .attr("cy", d => y(d.value));

    dots.exit().remove();

    // Current Time Indicator (Vertical Line)
    let timeIndicator = lineG.select(".time-indicator");
    if (timeIndicator.empty()) {
        timeIndicator = lineG.append("line")
            .attr("class", "time-indicator")
            .attr("stroke", "var(--accent-hover)")
            .attr("stroke-width", 2)
            .attr("stroke-dasharray", "4 4")
            .style("pointer-events", "none");
    }

    const currentSemData = trendData[currentIndex];
    if (currentSemData) {
        timeIndicator
            .transition().duration(duration).ease(d3.easeLinear)
            .attr("x1", x(currentSemData.semester))
            .attr("x2", x(currentSemData.semester))
            .attr("y1", innerMargin.top)
            .attr("y2", height - innerMargin.bottom);
        
        // Emphasize current dot
        dots.merge(dotsEnter).each(function(d) {
            if (d.index === currentIndex) {
                d3.select(this)
                    .transition().duration(duration).ease(d3.easeLinear)
                    .attr("r", 7)
                    .attr("fill", "var(--accent)");
            } else {
                d3.select(this)
                    .transition().duration(duration).ease(d3.easeLinear)
                    .attr("r", 5)
                    .attr("fill", "var(--bg-surface)");
            }
        });
    }
}

// --- Dynamic Legend Generator ---
function updateLegend() {
    const legend = d3.select("#chart-legend");
    legend.html(""); // Clear previous

    if (activeChartType === 'line') {
        legend.html(`
            <div class="legend-item"><span style="background: var(--accent);" class="legend-color"></span><span>總出國學生人數趨勢</span></div>
        `);
        return;
    }

    if (activeChartType === 'map') {
        legend.html(`
            <div class="legend-item"><span style="background: linear-gradient(90deg, #93c5fd, #1e3a8a);" class="legend-color" style="width: 40px; border-radius: 2px;"></span><span>學生人數 (低至高)</span></div>
        `);
        return;
    }

    if (colorTheme === 'density') {
        legend.html(`
            <div class="legend-item"><span style="background: linear-gradient(90deg, #93c5fd, #1e3a8a);" class="legend-color" style="width: 40px; border-radius: 2px;"></span><span>學生人數密度 (低至高)</span></div>
        `);
    } else if (colorTheme === 'establishment') {
        legend.html(`
            <div class="legend-item"><span class="legend-color public"></span><span>公立大專院校</span></div>
            <div class="legend-item"><span class="legend-color private"></span><span>私立大專院校</span></div>
        `);
    } else if (colorTheme === 'category') {
        legend.html(`
            <div class="legend-item"><span class="legend-color univ"></span><span>一般大學</span></div>
            <div class="legend-item"><span class="legend-color tech"></span><span>技專校院</span></div>
        `);
    } else {
        legend.html(`
            <div class="legend-item"><span style="background: ${schoolColorScale('A')};" class="legend-color"></span><span>彩色區分各校</span></div>
        `);
    }
}

// --- Get Colors based on configuration ---
function getFillColor(d, maxVal = 1) {
    if (colorTheme === 'density') {
        // Shift interpolator to avoid pure white/extremely light blue for better visibility in light mode
        const scale = d3.scaleSequential(t => d3.interpolateBlues(0.3 + 0.7 * t)).domain([0, maxVal || 1]);
        return d.value > 0 ? scale(d.value) : "var(--bg-surface)";
    } else if (colorTheme === 'establishment') {
        return d.設立別 === '公立' ? '#2b4c7e' : '#cfa135';
    } else if (colorTheme === 'category') {
        return d.學校類別 === '一般大學' ? '#4a7c7a' : '#7d669e';
    } else {
        return schoolColorScale(d.name);
    }
}

// --- Highlight Search Query (No layout shift) ---
function highlightSearchedBars() {
    barsG.selectAll(".bar-rect")
        .attr("class", d => {
            let cls = "bar-rect";
            if (searchQuery && d.name.includes(searchQuery)) {
                cls += " highlighted";
            } else if (searchQuery) {
                cls += " dimmed";
            }
            return cls;
        });

    // Also highlight matching row in the bottom ranking table
    d3.selectAll("#ranking-table-body tr")
        .classed("highlighted-row", function() {
            const schoolName = d3.select(this).attr("data-school");
            return searchQuery && schoolName.includes(searchQuery);
        });
}

// --- Populate Bottom Stats Table ---
function updateTable(allData, activeVisibleCount, mode = 'school') {
    const tbody = d3.select("#ranking-table-body");
    tbody.html(""); // clear previous
    
    // Total value in this semester for percentage calculation
    const totalSemVal = d3.sum(allData, d => d.value) || 1;
    
    // Update headers based on mode
    const theadTr = d3.select("thead tr");
    if (mode === 'map') {
        theadTr.html(`
            <th style="width: 80px;">名次</th>
            <th>交流國家</th>
            <th>主要來源學校</th>
            <th style="text-align: right;" id="table-metric-header">出國人數</th>
            <th style="text-align: right; width: 120px;">佔比</th>
        `);
    } else {
        theadTr.html(`
            <th style="width: 80px;">名次</th>
            <th>學校名稱</th>
            <th>設立別</th>
            <th>學校類別</th>
            <th style="text-align: right;" id="table-metric-header">出國人數</th>
            <th style="text-align: right; width: 120px;">佔比</th>
        `);
    }

    // Display top 15 ranks in table (or active visible count)
    const tableLimit = Math.max(15, barCount);
    const tableData = allData.slice(0, tableLimit);

    tableData.forEach((d, idx) => {
        const percentage = ((d.value / totalSemVal) * 100).toFixed(1);
        const row = tbody.append("tr")
            .attr("data-name", d.name)
            .classed("highlighted-row", searchQuery && d.name.includes(searchQuery));
            
        row.append("td").html(`<span class="rank-badge">${idx + 1}</span>`);
        
        if (mode === 'map') {
            // Find max source school
            let maxSchool = "無";
            let maxSchoolVal = 0;
            if (d.rawRows) {
                const q = getActiveQueryState();
                const sumLongM = q.maleActive && q.longActive;
                const sumLongF = q.femaleActive && q.longActive;
                const sumShortM = q.maleActive && q.shortActive;
                const sumShortF = q.femaleActive && q.shortActive;
                const schoolSums = new Map();
                
                d.rawRows.forEach(r => {
                    let val = (sumLongM ? r.long_m : 0) + (sumLongF ? r.long_f : 0) + (sumShortM ? r.short_m : 0) + (sumShortF ? r.short_f : 0);
                    schoolSums.set(r.school, (schoolSums.get(r.school) || 0) + val);
                });
                
                schoolSums.forEach((val, s) => {
                    if (val > maxSchoolVal) {
                        maxSchoolVal = val;
                        maxSchool = s;
                    }
                });
            }
            
            row.append("td").html(`<strong>${d.name}</strong>`);
            row.append("td").html(`<span style="color:var(--text-primary); font-weight:600;">${maxSchool}</span> <span style="font-size:0.8rem; color:var(--text-secondary);">(${d3.format(",d")(maxSchoolVal)}人)</span>`);
        } else {
            row.append("td").html(`
                <strong>${d.name}</strong>
                <span class="school-tag ${d.設立別 === '公立' ? 'public' : 'private'}">${d.設立別}</span>
            `);
            row.append("td").text(d.設立別);
            row.append("td").text(d.學校類別);
        }

        row.append("td")
            .style("text-align", "right")
            .style("font-family", "var(--font-heading)")
            .style("font-weight", "600")
            .text(d3.format(",d")(d.value));
            
        row.append("td")
            .style("text-align", "right")
            .style("font-family", "var(--font-heading)")
            .style("color", "var(--text-secondary)")
            .text(`${percentage}%`);
    });

    // Update summary text
    d3.select("#table-metric-header").text("統計出國人數");
    d3.select("#table-summary-tag").text(`當期出國人數總計: ${d3.format(",d")(totalSemVal)} 人`);
}

// --- Tooltip Operations ---
function showTooltip(event, d) {
    // Dynamically query max region & program from rawRows matching the active filters
    let maxRegion = "無";
    let maxRegionVal = 0;
    let maxProg = "無";
    let maxProgVal = 0;

    if (d.rawRows && d.rawRows.length > 0) {
        const q = getActiveQueryState();
        const sumLongM = q.maleActive && q.longActive;
        const sumLongF = q.femaleActive && q.longActive;
        const sumShortM = q.maleActive && q.shortActive;
        const sumShortF = q.femaleActive && q.shortActive;

        const regionSums = new Map();
        const progSums = new Map();

        d.rawRows.forEach(row => {
            let val = (sumLongM ? row.long_m : 0) + 
                      (sumLongF ? row.long_f : 0) + 
                      (sumShortM ? row.short_m : 0) + 
                      (sumShortF ? row.short_f : 0);

            regionSums.set(row.region, (regionSums.get(row.region) || 0) + val);
            progSums.set(row.program, (progSums.get(row.program) || 0) + val);
        });

        regionSums.forEach((val, r) => {
            if (val > maxRegionVal) {
                maxRegionVal = val;
                maxRegion = r;
            }
        });

        progSums.forEach((val, p) => {
            if (val > maxProgVal) {
                maxProgVal = val;
                maxProg = p;
            }
        });
    }

    const activePercentage = d.total_students > 0 ? ((d.value / d.total_students) * 100).toFixed(1) : 0;

    const htmlContent = `
        <div class="title">${d.name}</div>
        <div class="meta">${d.設立別} · ${d.學校類別}</div>
        <div style="margin-top: 0.5rem; display: flex; flex-direction: column; gap: 0.25rem;">
            <div><strong>當前指標數值:</strong> <span class="value" style="color:var(--tooltip-highlight)">${d3.format(",d")(d.value)}</span> (${activePercentage}%)</div>
            <div style="border-top: 1px solid var(--tooltip-divider); margin-top: 0.25rem; padding-top: 0.25rem;"></div>
            <div><strong>總交流學生數:</strong> <span class="value">${d3.format(",d")(d.total_students)}</span> 人</div>
            <div><strong>性別分佈:</strong> 男 ${d3.format(",d")(d.male_students)} 人 (${(d.male_students/d.total_students*100 || 0).toFixed(0)}%) | 女 ${d3.format(",d")(d.female_students)} 人 (${(d.female_students/d.total_students*100 || 0).toFixed(0)}%)</div>
            <div><strong>進修長短:</strong> 長期 ${d3.format(",d")(d.long_term)} 人 | 短期 ${d3.format(",d")(d.short_term)} 人</div>
            <div><strong>主力交流區域:</strong> <span class="value" style="color:var(--tooltip-highlight-alt)">${maxRegion}</span> (${d3.format(",d")(maxRegionVal)}人)</div>
            <div><strong>主力就讀學制:</strong> <span class="value" style="color:var(--tooltip-highlight-alt)">${maxProg.replace("(日間)", "")}</span> (${d3.format(",d")(maxProgVal)}人)</div>
        </div>
    `;

    tooltip.html(htmlContent)
        .style("opacity", 1);
}

function showCountryTooltip(event, d, totalSemVal) {
    if (!d || d.total_students === 0 || !d.total_students) {
        tooltip.html(`
            <div class="title">${d ? d.name : 'Unknown'}</div>
            <div style="margin-top: 0.5rem;">
                <div><strong>當前指標數值:</strong> <span class="value" style="color:#60a5fa">0</span></div>
            </div>
        `).style("opacity", 1);
        return;
    }

    let maxSchool = "無";
    let maxSchoolVal = 0;
    let maxProg = "無";
    let maxProgVal = 0;

    if (d.rawRows && d.rawRows.length > 0) {
        const q = getActiveQueryState();
        const sumLongM = q.maleActive && q.longActive;
        const sumLongF = q.femaleActive && q.longActive;
        const sumShortM = q.maleActive && q.shortActive;
        const sumShortF = q.femaleActive && q.shortActive;

        const schoolSums = new Map();
        const progSums = new Map();

        d.rawRows.forEach(row => {
            let val = (sumLongM ? row.long_m : 0) + 
                      (sumLongF ? row.long_f : 0) + 
                      (sumShortM ? row.short_m : 0) + 
                      (sumShortF ? row.short_f : 0);

            schoolSums.set(row.school, (schoolSums.get(row.school) || 0) + val);
            progSums.set(row.program, (progSums.get(row.program) || 0) + val);
        });

        schoolSums.forEach((val, s) => {
            if (val > maxSchoolVal) {
                maxSchoolVal = val;
                maxSchool = s;
            }
        });

        progSums.forEach((val, p) => {
            if (val > maxProgVal) {
                maxProgVal = val;
                maxProg = p;
            }
        });
    }

    const activePercentage = totalSemVal > 0 ? ((d.value / totalSemVal) * 100).toFixed(1) : 0;

    const htmlContent = `
        <div class="title">${d.name}</div>
        <div style="margin-top: 0.5rem; display: flex; flex-direction: column; gap: 0.25rem;">
            <div><strong>當前指標數值:</strong> <span class="value" style="color:var(--tooltip-highlight)">${d3.format(",d")(d.value)}</span> (${activePercentage}%)</div>
            <div style="border-top: 1px solid var(--tooltip-divider); margin-top: 0.25rem; padding-top: 0.25rem;"></div>
            <div><strong>總交流學生數:</strong> <span class="value">${d3.format(",d")(d.total_students)}</span> 人</div>
            <div><strong>性別分佈:</strong> 男 ${d3.format(",d")(d.male_students)} 人 (${(d.male_students/d.total_students*100 || 0).toFixed(0)}%) | 女 ${d3.format(",d")(d.female_students)} 人 (${(d.female_students/d.total_students*100 || 0).toFixed(0)}%)</div>
            <div><strong>進修長短:</strong> 長期 ${d3.format(",d")(d.long_term)} 人 | 短期 ${d3.format(",d")(d.short_term)} 人</div>
            <div><strong>主要來源學校:</strong> <span class="value" style="color:var(--tooltip-highlight-alt)">${maxSchool}</span> (${d3.format(",d")(maxSchoolVal)}人)</div>
            <div><strong>主力就讀學制:</strong> <span class="value" style="color:var(--tooltip-highlight-alt)">${maxProg.replace("(日間)", "")}</span> (${d3.format(",d")(maxProgVal)}人)</div>
        </div>
    `;

    tooltip.html(htmlContent)
        .style("opacity", 1);
}

function moveTooltip(event) {
    // Bound the tooltip to stay inside viewport
    const tooltipWidth = tooltip.node().clientWidth;
    const tooltipHeight = tooltip.node().clientHeight;
    
    let left = event.pageX + 15;
    if (left + tooltipWidth > window.innerWidth) {
        left = event.pageX - tooltipWidth - 15;
    }
    
    let top = event.pageY - 15;
    if (top + tooltipHeight > window.innerHeight + window.scrollY) {
        top = window.innerHeight + window.scrollY - tooltipHeight - 15;
    }

    tooltip
        .style("left", left + "px")
        .style("top", top + "px");
}

function hideTooltip() {
    tooltip.style("opacity", 0);
}

// --- Playback Control System ---
function togglePlay() {
    if (isPlaying) {
        pause();
    } else {
        play();
    }
}

function play() {
    isPlaying = true;
    
    // Update play button icons
    d3.select("#icon-play").style("display", "none");
    d3.select("#icon-pause").style("display", "block");

    // Loop logic
    const nextStep = () => {
        if (!isPlaying) return;
        
        if (currentIndex >= semesters.length - 1) {
            // Loop back to start
            currentIndex = 0;
            renderFrame(currentIndex, 500); // quick jump transition
            playTimer = setTimeout(nextStep, 700);
        } else {
            currentIndex++;
            renderFrame(currentIndex, speed - 150); // reserve some margin for drawing
            playTimer = setTimeout(nextStep, speed);
        }
    };
    
    // Schedule immediately
    nextStep();
}

function pause() {
    isPlaying = false;
    if (playTimer) {
        clearTimeout(playTimer);
        playTimer = null;
    }
    
    // Update play button icons
    d3.select("#icon-play").style("display", "block");
    d3.select("#icon-pause").style("display", "none");
}

// --- Utility: Debounce for window resizing ---
function debounce(func, wait) {
    let timeout;
    return function(...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(this, args), wait);
    };
}

// --- GSAP Entrance Animation Sequence ---
function runEntranceAnimation() {
    const tl = gsap.timeline({ defaults: { ease: "power3.out", duration: 0.8 } });
    
    // Set initial values
    gsap.set("header", { opacity: 0, y: -20 });
    gsap.set("aside.glass-panel", { opacity: 0, x: -30 });
    gsap.set(".playback-panel", { opacity: 0, y: 20 });
    gsap.set(".chart-card", { opacity: 0, y: 20 });
    gsap.set(".stats-card", { opacity: 0, y: 20 });
    
    // Staggered reveal
    tl.to("header", { opacity: 1, y: 0, duration: 0.5 })
      .to("aside.glass-panel", { opacity: 1, x: 0, duration: 0.6 }, "-=0.2")
      .to(".playback-panel", { opacity: 1, y: 0, duration: 0.4 }, "-=0.3")
      .to(".chart-card", { opacity: 1, y: 0, duration: 0.4 }, "-=0.3")
      .to(".stats-card", { opacity: 1, y: 0, duration: 0.4 }, "-=0.3");
}
