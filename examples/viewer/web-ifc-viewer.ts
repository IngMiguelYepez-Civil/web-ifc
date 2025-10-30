import { IfcAPI, ms } from '../../dist/web-ifc-api';
import { IfcThree } from './web-ifc-three';
import { Init3DView, InitBasicScene, scene } from './web-ifc-scene';
import * as Monaco from 'monaco-editor';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as ts_decl from "./ts_src";
import * as ts from "typescript";
import { exampleCode } from './example';

let ifcAPI = new IfcAPI();
ifcAPI.SetWasmPath("")
let ifcThree = new IfcThree(ifcAPI);

let timeout = undefined;

function Edited(monacoEditor: Monaco.editor.IStandaloneCodeEditor)
{
    let code = monacoEditor.getValue();
    let model = ifcAPI.CreateModel();

    window.localStorage.setItem('code', code);
    console.log("Saved code...");

}

if (typeof window != 'undefined')
{
//@ts-ignore
window.InitMonaco = (monaco: any) => {
    console.log(ts_decl.ifc_schema);
    // validation settings
    monaco.languages.typescript.javascriptDefaults.setDiagnosticsOptions({
        noSemanticValidation: true,
        noSyntaxValidation: false
    });
    
    // compiler options
    monaco.languages.typescript.javascriptDefaults.setCompilerOptions({
        target: monaco.languages.typescript.ScriptTarget.ES6,
        allowNonTsExtensions: true
    });
    //@ts-ignore
    console.log(monaco.languages.typescript.typescriptDefaults.addExtraLib(ts_decl.ifc_schema));
    console.log(monaco.languages.typescript.typescriptDefaults.addExtraLib(ts_decl.ifc_schema_helper));
    console.log(monaco.languages.typescript.typescriptDefaults.addExtraLib(ts_decl.wifcapi));
}
}

function initMonacoEditor(monacoEditor: Monaco.editor.IStandaloneCodeEditor)
{
    let item = window.localStorage.getItem("code");
    console.log(item);

    if (item)
    {
        monacoEditor.setValue(item);
    }
    else
    {
        monacoEditor.setValue(exampleCode);
    }

    monacoEditor.onDidChangeModelContent((e) => {
        if (timeout)
        {
            clearTimeout(timeout);
        }
        timeout = setTimeout(() => Edited(monacoEditor), 1000);
    });

    setTimeout(() => {
        Edited(monacoEditor);
    }, 1000);
}

if (typeof window != 'undefined')
{
//@ts-ignore
window.InitWebIfcViewer = async (monacoEditor: Monaco.editor.IStandaloneCodeEditor) => {
  await ifcAPI.Init();
  initMonacoEditor(monacoEditor);
  const fileInput = document.getElementById('finput');
  fileInput.addEventListener('change', fileInputChanged);
  const codereset = document.getElementById('rcode');
  codereset.addEventListener('click', resetCode);
  const coderun = document.getElementById('runcode');
  coderun.addEventListener('click', runCode);
  Init3DView();
};
}

async function runCode() {
  let model = ifcAPI.CreateModel();

  scene.clear();
  InitBasicScene();

  let code = window.localStorage.getItem('code');
  let compiled = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS }})

  // this is where we do evil stuff
  {
      console.log(` --- Starting EVAL!`);
      eval(compiled.outputText + `BuildModel(model, ifcAPI)`);
      console.log(` --- Ending EVAL!`);
  }

  let ifcData = ifcAPI.ExportFileAsIFC(model);
  let ifcDataString = new TextDecoder().decode(ifcData);
  console.log(ifcDataString);

  ifcThree.LoadAllGeometry(scene, model);

  ifcAPI.CloseModel(model);

  let m2 = ifcAPI.OpenModel(ifcData);
  ifcThree.LoadAllGeometry(scene, m2);
}

async function resetCode() {
    window.localStorage.setItem('code', exampleCode);
    location.reload();
}

async function fileInputChanged() {
  let fileInput = <HTMLInputElement>document.getElementById('finput');
  if (fileInput.files.length == 0) return console.log('No files selected!');
  const file = fileInput.files[0];
  const extension = file.name.split('.').pop().toLowerCase();

  if (extension === 'ifc') {
    const reader = new FileReader();
    reader.onload = () => {
      const data = new Uint8Array(reader.result as ArrayBuffer);
      LoadModel(data);
      fileInput.value = '';
    };
    reader.readAsArrayBuffer(file);
  } else {
    const url = URL.createObjectURL(file);
    loadThreeModel(url, extension);
    fileInput.value = '';
  }
}

function loadThreeModel(url: string, extension: string) {
  scene.clear();
  InitBasicScene();

  let loader;
  switch (extension) {
    case 'obj':
      loader = new OBJLoader();
      break;
    case 'fbx':
      loader = new FBXLoader();
      break;
    case 'glb':
    case 'gltf':
      loader = new GLTFLoader();
      break;
    default:
      console.error('Unsupported file type');
      return;
  }

  loader.load(url, (model: any) => {
    scene.add(model.scene || model);
  },
  undefined,
  (error: any) => {
    console.error(error);
  });
}

async function LoadModel(data: Uint8Array) {
    const start = ms();
    //TODO: This needs to be fixed in the future to rely on elalish/manifold
    const modelID = ifcAPI.OpenModel(data, { COORDINATE_TO_ORIGIN: true, USE_FAST_BOOLS: false }); 
    const time = ms() - start;
    console.log(`Opening model took ${time} ms`);
    ifcThree.LoadAllGeometry(scene, modelID);

    // log errors to console
    let errors = ifcAPI.GetAndClearErrors(modelID);
    for (let i = 0; i < errors.size(); i++)
    {
        console.log(errors.get(i));
    }

    //Example to get all types used in the model
    let types = await ifcAPI.GetAllTypesOfModel(modelID);
    for (let i = 0; i < types.length; i++) {
        let type = types[i];
        //console.log(type);
        //console.log(type.typeID);
        //console.log(type.typeName);
    }

    ifcAPI.CloseModel(modelID);
}