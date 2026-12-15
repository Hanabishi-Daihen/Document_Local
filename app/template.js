/* ManualHub – default checklist template for a Power Transformer Instruction Manual.
 * Built from the legacy IM folder structure (Cover + Section A–D).
 * Every chapter has an owner department; every item is one document slot.
 * Edit freely: the template is copied into each new project's project.json.
 */
window.MH_DEPARTMENTS = [
  { id: 'MECH', th: 'ออกแบบเครื่องกล', en: 'Mechanical Design', color: '#2563eb' },
  { id: 'ELEC', th: 'ออกแบบไฟฟ้า', en: 'Electrical Design', color: '#d97706' },
  { id: 'PROC', th: 'จัดซื้อ', en: 'Procurement', color: '#7c3aed' },
  { id: 'QA',   th: 'QA / QC', en: 'Quality Assurance', color: '#059669' },
  { id: 'SERV', th: 'บริการ / ติดตั้ง', en: 'Service & Site', color: '#db2777' },
  { id: 'DC',   th: 'Document Control', en: 'Document Control', color: '#475569' }
];

(function () {
  const I = (title, docNo, group) => ({ title, docNo: docNo || '', group: group || '' });

  window.MH_TEMPLATE = [
    {
      code: 'A', title: 'AS-BUILT DRAWING', th: 'แบบงานจริง',
      chapters: [
        { title: 'Rating Plate Drawing', owner: 'MECH', items: [
          I('Rating plate', 'WD-xxxx-01-02-1'),
          I('Valves arrangement plate', 'WD-xxxx-01-02-2')
        ]},
        { title: 'Outline Drawing', owner: 'MECH', items: [
          I('Outline drawing of on-load tap changing transformer', 'CS-'),
          I('Isometric outline drawing', 'CS-'),
          I('Foundation drawing', 'CS-')
        ]},
        { title: 'Drawings for Transformer', owner: 'MECH', items: [
          I('LV air filled cable box'), I('Frame assembly'), I('Core assembly'),
          I('Internal conservator with air bag arrangement'),
          I('Grounding conductor for HV neutral'), I('Conservator and pipe assembly'),
          I('Transportation drawing'), I('Radiator'),
          I('HV bushing'), I('LV bushing'), I('HV.N bushing'), I('Cooling fans'),
          I('Winding thermometer'), I('Oil thermometer'), I('Pressure relief device'),
          I('Dehydrating breather'), I('Oil level gauge (main conservator)'),
          I('Oil level gauge (OLTC conservator)'), I('Buchholz relay'),
          I('On-load tap changer'), I('Motor drive unit'), I('Oil flow relay'),
          I('Butterfly valve for radiator'), I('Butterfly valve for Buchholz relay'),
          I('Globe valve'), I('Rubber bag'), I('Painting process'),
          I('Piping system for wiring'), I('Connection of HV.N bushing'),
          I('Connection of HV bushing'), I('Connection of LV bushing'),
          I('Setting for transformer')
        ]},
        { title: 'Drawings for Control Circuit', owner: 'ELEC', items: [
          I('Local control cubicle – cover page'),
          I('Control circuit drawing (schematic & wiring)')
        ]}
      ]
    },
    {
      code: 'B', title: 'OPERATION MANUAL', th: 'คู่มือการใช้งาน',
      chapters: [
        { title: "Transformer's Accessories Operating Instructions", owner: 'PROC', items: [
          I('Technical data', '', 'On-load tap changer'),
          I('Operating instructions', '', 'On-load tap changer'),
          I('Drive shaft', '', 'Drive shaft'),
          I('Protective relay', '', 'Protective relay'),
          I('Technical data', '', 'Motor drive unit'),
          I('Operating instructions', '', 'Motor drive unit'),
          I('Technical data', '', 'Condenser bushing'),
          I('Manual', '', 'Condenser bushing'),
          I('Drawing of HV bushing', '', 'Condenser bushing'),
          I('Technical data', '', 'Solid type bushing'),
          I('Drawing of HV.N bushing', '', 'Solid type bushing'),
          I('Drawing of LV bushing', '', 'Solid type bushing'),
          I('Rubber cell type conservator instruction', '', 'Conservator'),
          I('Technical – main conservator', '', 'Dial type oil level gauge'),
          I('Technical – OLTC conservator', '', 'Dial type oil level gauge'),
          I('Drawing – main conservator', '', 'Dial type oil level gauge'),
          I('Drawing – OLTC conservator', '', 'Dial type oil level gauge'),
          I('Dehydrating breather', '', 'Dehydrating breather'),
          I('Technical data', '', 'Pressure relief device'),
          I('Manual', '', 'Pressure relief device'),
          I('Drawing for main tank', '', 'Pressure relief device'),
          I('Technical data', '', 'Buchholz relay & air detector'),
          I('Manual', '', 'Buchholz relay & air detector'),
          I('Drawing', '', 'Buchholz relay & air detector'),
          I('Manual', '', 'Dial type thermometer'),
          I('Drawing – winding thermometer', '', 'Dial type thermometer'),
          I('Drawing – oil thermometer', '', 'Dial type thermometer'),
          I('Radiator valve', '', 'Connecting valve'),
          I('For main conservator', '', 'Connecting valve'),
          I('For OLTC conservator', '', 'Connecting valve'),
          I('Drawing for OLTC conservator', '', 'Connecting valve'),
          I('Class 150 valve', '', 'Valve'),
          I('Equalizing valve', '', 'Valve'),
          I('Oil sampling plug', '', 'Valve'),
          I('Drain plug', '', 'Valve'),
          I('Ball valve (gas release)', '', 'Valve'),
          I('Product data sheet', '', 'Insulating oil'),
          I('Safety data sheet (SDS)', '', 'Insulating oil'),
          I('Technical data', '', 'Cooling fan'),
          I('Manual', '', 'Cooling fan')
        ]},
        { title: 'Control Device Catalog', owner: 'ELEC', items: [
          I('Thermostat'), I('Miniature circuit breaker'), I('Motor circuit breaker'),
          I('Cam switch'), I('Magnetic contactor'), I('Auxiliary relay'),
          I('Pilot lamp'), I('Transmitter'), I('Selector switch'),
          I('Open phase relay'), I('Door switch'), I('Heater'),
          I('Terminal block'), I('Test terminal'), I('Socket outlet'),
          I('LED service lamp')
        ]}
      ]
    },
    {
      code: 'C', title: 'TRANSPORTATION & INSTALLATION MANUAL', th: 'คู่มือขนส่งและติดตั้ง',
      chapters: [
        { title: 'Transportation', owner: 'SERV', items: [
          I('Cautions for transportation', 'IE-12101 C'),
          I('Inspection and instruction on arrival at site', 'IE-11101 D')
        ]},
        { title: 'Before Installation', owner: 'SERV', items: [
          I('Summary of the storage method of power transformer', 'IE-78042'),
          I('Inspection of packages and unpacking', 'IE-14101')
        ]},
        { title: 'Installation', owner: 'SERV', items: [
          I('Cautions for transformer installation', 'IE-13404 D'),
          I('Supervision for work and safety measures', 'IE-15101 A'),
          I('Preparation of tools, instruments and measurement', 'IE-81101 A'),
          I('Flow chart for installation (general)', 'IN-10013 C'),
          I('Setting of the transformer tank on a bed', 'ED-IM-17111'),
          I('De-aerated oil filling up to the level above the coil', 'IE-41201 A'),
          I('Fitting of radiator', 'IE-61202 B'),
          I('Fitting of mounts for bushing', 'IE-62701 A'),
          I('Fitting of conservator', 'IE-63401 D'),
          I('Fitting of cooling fan', 'IN-05001 B'),
          I('Oil piping', 'IE-66201 A'),
          I('Piping and wiring of electric system', 'IE-66301'),
          I('Fitting of bushing', 'IE-62101'),
          I('Fitting of solid type bushing (plate type)', 'IE-62303'),
          I('Fitting of solid type bushing (52 kV type)', 'IN-01004'),
          I('Oil filling and draining process', 'IN-09196'),
          I('Caution for thermometer lead line into local control cabinet', 'IN-10012 B')
        ]},
        { title: 'After Installation', owner: 'QA', items: [
          I('Inspection and test after installation', 'ED-IM-17112'),
          I('Field test after installation', 'IE-54201 A'),
          I('Painting', 'IE-72101'),
          I('Re-drying of the transformer at job site', 'X-80-02'),
          I('Caution when energizing transformer', 'IE-55101')
        ]}
      ]
    },
    {
      code: 'D', title: 'MAINTENANCE MANUAL', th: 'คู่มือบำรุงรักษา',
      chapters: [
        { title: 'Instruction for Maintenance & Inspection of Transformer', owner: 'SERV', items: [
          I('Instruction for maintenance and inspection of transformer', '9063 B'),
          I('Supplement for maintenance and inspection of transformer', 'NE-TC6-061 B')
        ]},
        { title: 'Maintenance Checking of Control Devices', owner: 'ELEC', items: [
          I('Maintenance checking of control devices', 'ED-IM-17154'),
          I('Moisture protection in local control cabinet', 'IN-10016')
        ]}
      ]
    }
  ];
})();
