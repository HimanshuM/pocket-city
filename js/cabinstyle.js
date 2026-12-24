// One palette for the live instruments, fascia and wheel. The needle angles,
// hand contacts and display mounts stay in the same place across styles.
const touring={rim:'touring',accent:'#8ad5e7',fascia:0x40312b,edge:0xc3a886,wood:true};
const utility={rim:'utility',accent:'#ffbc56',fascia:0x49505a,edge:0x8e9597,shelf:true};
const compact={rim:'compact',accent:'#65e7d7',fascia:0x235956,edge:0x62bcb0,round:true};
const styles={
  sedan:touring,wagon:touring,hatch:compact,city:compact,van:utility,pickup:utility,
  sports:{rim:'sport',accent:'#ff5541',fascia:0x241e24,edge:0xc52320,round:true},
  roadster:{rim:'classic',accent:'#f2c688',fascia:0x94482b,edge:0xe2ccaa,round:true,wood:true},
  muscle:{rim:'classic',accent:'#ff963d',fascia:0x453023,edge:0xc89962,wood:true},
  suv:{rim:'utility',accent:'#94ccff',fascia:0x303741,edge:0x95a8ba},
  taxi:{rim:'touring',accent:'#ffd263',fascia:0x393a3d,edge:0xcb993c}
};
function cabinStyle(type){return styles[type]??touring;}
export {cabinStyle};
