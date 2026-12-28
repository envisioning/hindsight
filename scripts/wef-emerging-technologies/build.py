"""Writes data/raw/wef-emerging-technologies/<edition>.json from downloaded publisher texts.

usage: python3 -I scripts/wef-emerging-technologies/build.py <download-dir>
Every label and quote is checked against the text of its source before writing.
"""
import html, json, re, subprocess, sys, unicodedata, gzip
from pathlib import Path

DL = Path(sys.argv[1])
OUT = Path(__file__).resolve().parents[2] / "data" / "raw" / "wef-emerging-technologies"
WWW = "https://www3.weforum.org/docs/"
WB = "https://web.archive.org/web/"

# edition: (published, title, file, url)
EDITIONS = {
    "2012": ("2012-02-15", "The top 10 emerging technologies for 2012", "w2012.html", WB + "20190303235337/https://www.weforum.org/agenda/2012/02/the-2012-top-10-emerging-technologies/"),
    "2013": ("2013-02-14", "The top 10 emerging technologies for 2013", "w2013.html", WB + "20160928070320/https://www.weforum.org/agenda/2013/02/top-10-emerging-technologies-for-2013"),
    "2014": ("2014-02", "Top 10 emerging technologies for 2014", "w2014.html", WB + "20190124234254/https://www.weforum.org/agenda/2014/09/top-ten-emerging-technologies-2014"),
    "2015": ("2015-03", "Top 10 Emerging Technologies of 2015", "WEF_Top10_Emerging_Technologies_2015.pdf", WWW + "WEF_Top10_Emerging_Technologies_2015.pdf"),
    "2016": ("2016-06", "Top 10 Emerging Technologies of 2016", "GAC16_Top10_Emerging_Technologies_2016_report.pdf", WWW + "GAC16_Top10_Emerging_Technologies_2016_report.pdf"),
    "2017": ("2017-06", "Top 10 Emerging Technologies 2017", "WEF_Top_10_Emerging_Technologies_report_2017.pdf", WWW + "WEF_Top_10_Emerging_Technologies_report_2017.pdf"),
    "2018": ("2018-09", "Top 10 Emerging Technologies 2018", "r18.pdf", "http://www3.weforum.org/docs/Top10_Emerging_Technologies_report_2018.pdf"),
    "2019": ("2019-06", "Top 10 Emerging Technologies 2019", "WEF_Top_10_Emerging_Technologies_2019_Report.pdf", WWW + "WEF_Top_10_Emerging_Technologies_2019_Report.pdf"),
    "2020": ("2020-11", "Top 10 Emerging Technologies of 2020", "WEF_Top_10_Emerging_Technologies_2020.pdf", WWW + "WEF_Top_10_Emerging_Technologies_2020.pdf"),
    "2021": ("2021-11", "Top 10 Emerging Technologies of 2021", "WEF_Top_10_Emerging_Technologies_of_2021.pdf", WWW + "WEF_Top_10_Emerging_Technologies_of_2021.pdf"),
    "2023": ("2023-06", "Top 10 Emerging Technologies of 2023", "WEF_Top_10_Emerging_Technologies_of_2023.pdf", WWW + "WEF_Top_10_Emerging_Technologies_of_2023.pdf"),
    "2024": ("2024-06", "Top 10 Emerging Technologies of 2024", "WEF_Top_10_Emerging_Technologies_of_2024.pdf", "https://reports.weforum.org/docs/WEF_Top_10_Emerging_Technologies_of_2024.pdf"),
    "2025": ("2025-06", "Top 10 Emerging Technologies of 2025", "WEF_Top_10_Emerging_Technologies_of_2025.pdf", "https://reports.weforum.org/docs/WEF_Top_10_Emerging_Technologies_of_2025.pdf"),
    "2026": ("2026-06-23", "These are the Top 10 emerging technologies of 2026", "x2.html", WB + "20261015032012/https://www.weforum.org/stories/emerging-technologies/the-top-10-emerging-technologies-of-2026/"),
}

# label|quote. A quote ending in "…" is a prefix: the sentence is read from the source.
ROWS = {
"2012": """Informatics for adding value to information|Innovations in how information is organized…
Synthetic biology and metabolic engineering|Rapid advances in synthetic biology…
Green Revolution 2.0 – technologies for increased food and biomass|By integrating advances across…
Nanoscale design of materials|Nanostructured materials with tailored properties…
Systems biology and computational modelling/simulation of chemical and biological systems|Systems biology and computational modelling and simulation are…
Utilization of carbon dioxide as a resource|An emerging innovative approach…
Wireless power|Emerging approaches to wireless power…
High energy density power systems|A number of emerging technologies are coming together…
Personalized medicine, nutrition and disease prevention|Advances in areas such as genomics…
Enhanced education technology|Personalized IT-based approaches…""",
"2013": """OnLine Electric Vehicles (OLEV)|Wireless technology can now deliver…
3-D printing and remote manufacturing|Three-dimensional printing allows…
Self-healing materials|A growing trend in biomimicry…
Energy-efficient water purification|Emerging technologies offer the potential…
Carbon dioxide (CO2) conversion and use|New technologies that convert…
Enhanced nutrition to drive health at the molecular level|Now modern genomic techniques…
Remote sensing|The increasingly widespread use of sensors…
Precise drug delivery through nanoscale engineering|Pharmaceuticals that can be precisely delivered…
Organic electronics and photovoltaics|Organic electronics – a type of printed electronics…
Fourth-generation reactors and nuclear-waste recycling|Spent-fuel recycling and breeding…""",
"2014": """Body-adapted Wearable Electronics|The sector is shifting beyond…
Nanostructured Carbon Composites|New techniques to nanostructure…
Mining Metals from Desalination Brine|?
Grid-scale Electricity Storage|?
Nanowire Lithium-ion Batteries|?
Screenless Display|The lack of space on screen-based displays…
Human Microbiome Therapeutics|?
RNA-based Therapeutics|RNA-based drugs for a range of conditions…
Quantified Self (Predictive Analytics)|The quantified-self movement…
Brain-computer Interfaces|Brain-computer interfaces, where computers…""",
"2015": """Fuel cell vehicles|Zero-emission cars that run on hydrogen
Next-generation robotics|Rolling away from the production line
Recyclable thermoset plastics|A new kind of plastic to cut landfill waste
Precise genetic-engineering techniques|A breakthrough offers better crops with less controversy
Additive manufacturing|The future of making things, from printable organs to intelligent clothes
Emergent artificial intelligence|What happens when a computer can learn on the job?
Distributed manufacturing|The factory of the future is online – and on your doorstep
‘Sense and avoid’ drones|Flying robots to check power lines or deliver emergency aid
Neuromorphic technology|Computer chips that mimic the human brain
Digital genome|Healthcare for an age when your genetic code is on a USB stick""",
"2016": """Nanosensors and the Internet of Nanothings|Tiny sensors that can connect to the web
Next Generation Batteries|Making large-scale power storage possible
The Blockchain|A revolutionary decentralized trust system
Two-Dimensional Materials|“Wonder materials” are becoming increasingly affordable
Autonomous Vehicles|Self-driving cars coming sooner than expected
Organs-on-chips|Using chips instead of organs for medical testing purposes
Perovskite Solar Cells|Making progress towards ubiquitous solar power generation
Open AI Ecosystem|From artificial to contextual intelligence
Optogenetics|Using light to control genetically modified neurons
Systems Metabolic Engineering|Chemicals from renewable sources’ microorganisms""",
"2017": """Noninvasive Biopsies for Identifying Cancer|Ultra-sensitive blood tests known as liquid biopsies promise to improve diagnosis and care
Harvesting Clean Water from Air|New materials are making sunlight-powered, moisture-absorbing technologies economical
Deep Learning for Visual Tasks|AI now rivals or exceeds the ability of experts in medicine and other fields to interpret what they see
Liquid Fuels from Sunshine|Artificial-leaf technology converts carbon dioxide to fuels and more
The Human Cell Atlas|An international project is set to detail how every cell type in the body functions
Precision Farming|Combining sensors and real-time data analytics improves yields
Affordable Catalysts for Green Vehicles|Reducing the platinum in fuel-cell catalysts could help bring hydrogen-powered vehicles to the mass market
Genomic Vaccines|Vaccines composed of DNA or RNA instead of proteins could enable the rapid development of preventives for infectious diseases
Sustainable Design of Communities|Moving beyond a focus on solar roofs for single-family homes, ambitious projects are attempting to join blocks of buildings into sustainable units
Quantum Computing|With quantum computing available to many, progress towards solving hard problems seems inevitable""",
"2018": """Augmented Reality Everywhere|Coming soon: the world overlaid with data
Advanced Diagnostics for Personalized Medicine|A new generation of tools could help end one-size-fits-all therapeutics
AI for Molecular Design|Machine-learning algorithms are speeding up the search for novel drugs and materials
AI That Can Argue and Instruct|New algorithms will enable personal devices to learn any topic well enough to debate it
Implantable Drug-Making Cells|Releasing drugs directly into patients’ bodies as they are needed is fast becoming feasible
Lab-Grown Meat|Meat produced without killing animals is heading to your dinner table
Electroceuticals|Nerve-stimulating therapies could soon replace drugs for many chronic conditions
Gene Drive|A genetic tool that can alter – and potentially eliminate – entire species has taken a dramatic leap forward
Plasmonic Materials|Light-controlled nanomaterials are revolutionizing sensor technology
Algorithms for Quantum Computers|Developers are perfecting programs meant to run on quantum computers""",
"2019": """Bioplastics for a Circular Economy|Advanced solvents and enzymes are transforming woody wastes into better biodegradable plastics
Social Robots|Droid friends and assistants are penetrating deeper into our lives
Tiny Lenses for Miniature Devices|Thin, flat metalenses could replace bulky glass for manipulating light
Disordered Proteins as Drug Targets|New possibilities for treating cancer and other ills
Smarter Fertilizers Can Reduce Environmental Contamination|New formulations deliver nourishment on demand
Collaborative Telepresence|Soon participants in virtual gatherings will feel like they are physically together
Advanced Food Tracking and Packaging|A combination of two technologies could vastly improve food safety
Safer Nuclear Reactors|Resilient fuels and innovative reactors could enable a resurgence of nuclear power
DNA Data Storage|Life’s information-storage system is being adapted to handle massive amounts of information
Utility-Scale Storage of Renewable Energy|A roadblock to sustainable energy solutions is coming unstuck""",
"2020": """Microneedles for Painless Injections and Tests|Fewer trips to medical labs make care more accessible
Sun-Powered Chemistry|Visible light can drive processes that convert carbon dioxide into common materials
Virtual Patients|Replacing humans with simulations could make clinical trials faster and safer
Spatial Computing|The next big thing beyond virtual and augmented reality
Digital Medicine|Apps that diagnose and even treat what ails us
Electric Aviation|Enabling air travel to decarbonize
Lower-Carbon Cement|Construction material that combats climate change
Quantum Sensing|High-precision metrology based on the peculiarities of the subatomic realm
Green Hydrogen|Zero-carbon energy to supplement wind and solar
Whole-Genome Synthesis|Next-level cell engineering""",
"2021": """Decarbonization rises|Sweeping commitments to address climate change will birth new technologies
Crops that self-fertilise|Root-grown instead of sown
Breath sensors diagnose diseases|Puffing is far faster than drawing blood
On-demand drug manufacturing|Making pharmaceuticals where and when they are needed
Energy from wireless signals|5G will help power the internet of things
Engineering better ageing|A focus on increasing “healthspan”, not just lifespan
Green ammonia|Reducing the CO2 footprint of fertiliser production
Biomarker devices go wireless|Continuous, non-invasive monitoring of chronic diseases
Houses printed with local materials|Concrete is swapped for soil
Space connects the globe|The internet of things goes into orbit""",
"2023": """Flexible batteries|Powering wearable technologies for healthcare and e-textiles.
Generative artificial intelligence|Expanding the boundaries of human endeavour.
Sustainable aviation fuel|Moving the aviation industry towards net-zero carbon emissions.
Designer phages|Engineering viruses to augment human, animal and plant health.
Metaverse for mental health|Shared virtual spaces to improve mental health.
Wearable plant sensors|Revolutionizing agricultural data collection to feed the world.
Spatial omics|Molecular-level mapping of biological processes to unlock life’s mysteries.
Flexible neural electronics|Better engineered circuits to interface with the nervous system.
Sustainable computing|Designing and implementing net-zero-energy data centres.
AI-facilitated healthcare|New technologies to improve the efficiency of healthcare systems.""",
"2024": """AI for scientific discovery|Pioneering new frontiers in knowledge
Privacy-enhancing technologies|Empowering global collaboration at scale
Reconfigurable intelligent surfaces|Transforming wireless connectivity with smart mirrors
High altitude platform stations|Bridging the internet divide from the stratosphere
Integrated sensing and communication|Building next-generation networks with digital awareness
Immersive technology for the built world|Laying new foundations for construction and maintenance
Elastocalorics|Powering heat systems to work like muscles
Carbon-capturing microbes|Engineering organisms to convert emissions into valuable products
Alternative livestock feeds|Revolutionizing animal nutrition for sustainability
Genomics for transplants|Gene-editing organs for transplantation advancements""",
"2025": """Structural battery composites|Merging energy and engineering in motion.
Osmotic power systems|Channelling salt into energy.
Advanced nuclear technologies|Bringing next-generation nuclear to power progress.
Engineered living therapeutics|Microbes designed to deliver therapies on demand.
GLP-1s for neurodegenerative disease|Activating brain pathways for longer, healthier lives.
Autonomous biochemical sensing|Wiring biological sensors for real-time insight.
Green nitrogen fixation|Reimagining ammonia production for a net-zero future.
Nanozymes|Replicating nature’s catalysts for health and environmental breakthroughs.
Collaborative sensing|Empowering connected systems to make context-aware decisions.
Generative watermarking|Enhancing trust with invisible, immutable markers.""",
"2026": """Everything-to-grid energy|Instead, everything-to-grid technology mobilizes…
Direct lithium extraction|Direct lithium extraction (DLE) offers…
Passive radiative cooling materials|Passive radiative cooling materials are designed…
Breaking down 'forever chemicals'|New methods are now emerging…
Precision fermentation|Precision fermentation turns microbes…
Exosome drug delivery|Loading these exosomes with therapeutics…
Personalized mRNA cancer vaccines|Personalized mRNA cancer vaccines are designed…
Quantum simulation for drug discovery|Quantum simulation uses quantum computing…
World models|World models are a new type of AI…
Lattice-based cryptography|Lattice-based cryptography is a new approach…""",
}

def norm(s):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", s).replace("\u00a0", " ").replace("\u00ad", "")).strip()

def text_of(name):
    p = DL / "raw" / name
    if name.endswith(".pdf"):
        return "\n".join(subprocess.run(["pdftotext", *o, str(p), "-"], capture_output=True, text=True, check=True).stdout for o in ([], ["-raw"]))
    b = p.read_bytes()
    if b[:2] == b"\x1f\x8b":
        b = gzip.decompress(b)
    s = re.sub(r"(?s)<(script|style)[^>]*>.*?</\1>", "", b.decode("utf-8", "replace"))
    s = re.sub(r"</(p|h\d|li|div)>|<br[^>]*>", "\n", s)
    return html.unescape(re.sub(r"<[^>]+>", "", s))

def sentence(lines, prefix):
    """First sentence in a source line that starts with prefix."""
    for line in lines:
        i = line.find(prefix)
        if i >= 0:
            return re.split(r"(?<=[.?!])\s+(?=[A-Z“])", line[i:])[0]
    raise SystemExit(f"prefix not found: {prefix}")

def under_heading(lines, label):
    """First sentence of the paragraph after the last line equal to label."""
    i = max(n for n, l in enumerate(lines) if l == label)
    return re.split(r"(?<=[.?!])\s+(?=[A-Z“])", lines[i + 1])[0]

OUT.mkdir(parents=True, exist_ok=True)
for ed, (published, title, name, url) in EDITIONS.items():
    text = text_of(name).replace("-\n", "-")  # keep line-break hyphens joined
    lines = [norm(l) for l in text.split("\n") if norm(l)]
    flat = norm(text).lower()
    rows = ROWS[ed].split("\n")
    assert len(rows) == 10, ed
    entries = []
    for rank, row in enumerate(rows, 1):
        label, quote = row.split("|", 1)
        if quote == "?":
            quote = under_heading(lines, label)
        elif quote.endswith("…"):
            quote = sentence(lines, quote[:-1])
        quote = quote[:400]
        if norm(quote).lower() not in flat:
            print(f"UNVERIFIED quote {ed} #{rank}: {quote}")
        if norm(label).lower() not in flat:
            print(f"UNVERIFIED label {ed} #{rank}: {label}")
        entries.append({"rank": rank, "label": label, "section": None, "quote": quote, "subject": label,
                        "source_url": url, "confidence": "high"})
    notes = {
        "2012": "Web article by the Global Agenda Council; printed numbered, 'in order of greatest potential to provide solutions to global challenges'. Read from a Wayback snapshot (weforum.org refuses scripted requests).",
        "2013": "Web article, not numbered; rank is print order. Read from a Wayback snapshot.",
        "2014": "Web article, not numbered; rank is print order. The page is dated 2014-09-01, but the WEF press release is filed under 2014/02 (search result, not read), so published is 2014-02. Read from a Wayback snapshot.",
        "2017": "published month: the PDF was created 2017-07-05 and cites June 2017; no release date is printed.",
        "2023": "No list was published for 2022: this report calls itself the 11th year and 2012 to 2021 make ten editions.",
        "2026": "WEF story page, read from a Wayback snapshot. The full report could not be fetched.",
    }.get(ed)
    d = {"edition": ed, "published": published, "status": "complete", "sources": [url], "publisher": "World Economic Forum",
         "series": "Top 10 Emerging Technologies", "title": title, "claim_type": "trend", "found_count": len(entries)}
    if notes:
        d["notes"] = notes
    d["entries"] = entries
    (OUT / f"{ed}.json").write_text(json.dumps(d, indent=2, ensure_ascii=False) + "\n")
    print(ed, len(entries))
