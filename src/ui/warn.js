'use strict';let n=Number(new URLSearchParams(location.search).get('sec'))||10;const e=document.getElementById('n');e.textContent=n;setInterval(()=>{if(n>0)e.textContent=--n},1000);
