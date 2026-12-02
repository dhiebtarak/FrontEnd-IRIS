const fs=require('fs'); const ts=require('typescript');
const path='src/app/contracts/facultative-information/facultative-information.component.ts';
let src=fs.readFileSync(path,'utf8');const ast=ts.createSourceFile(path,src,ts.ScriptTarget.Latest,true);
const cls=ast.statements.find(n=>ts.isClassDeclaration(n)); const members=new Map(cls.members.filter(m=>m.name).map(m=>[m.name.getText(ast),m]));
const fields=`cedentSearchControl isCedentLoading isMainCoverLoading isSectionsLoading isExtensionsLoading isCedentDropdownOpen isMainCoverDropdownOpen isCoverageDropdownOpen coverageSearch sectionSearch extensionSearch cedentLookupError mainCoverLookupError sectionsError extensionsError cedentResults coverageCatalog mainCovers sections extensions activeCedentIndex activeMainCoverIndex filteredCoverages filteredMainCovers selectedCoverageIds selectedSectionIds selectedExtensionIds availableSections availableExtensions groupedSections groupedExtensions filteredSections filteredExtensions groupedFilteredSections groupedFilteredExtensions selectedMainCovers selectedMainCover selectedSections selectedExtensions cedentOpenRequests mainCoverOpenRequests`.split(' ');
const methods=`openCedentDropdown closeCedentDropdown openMainCoverDropdown openCoverageDropdown closeMainCoverDropdown closeCoverageDropdown onCoverageSearchInput onCoverageFocusOut selectMainCover toggleMainCover clearMainCoverSelection removeMainCover makePrimaryMainCover isMainCoverSelected isPrimaryMainCover toggleSection onSectionSearchInput removeSection isSectionSelected toggleExtension onExtensionSearchInput removeExtension isExtensionSelected handleMainCoverKeydown setActiveMainCoverIndex formatCoverageLabel isMandatorySection isMandatoryExtension getCoverageParentLabel getSelectedCoverageDescription selectCedent clearCedentSelection handleCedentKeydown setActiveCedentIndex cedentLocationLabel bindCedentSearch bindMainCoverSearch bindCoverageSelection loadCoverageChildren loadExtensionsForSelection syncCedentValidation hasSelectedCedent getCedentLookupTerm moveActiveCedent moveActiveMainCover groupCoverageOptionsByParent clearCoverageChildren setSectionsEnabled setExtensionsEnabled mergeMandatoryIds uniqueCoverageOptions findCoverageOption findCoverageOptions filterCoverageOptions isMainCoverageLevel areNumberArraysEqual clearCedentSelectionError uniquePositiveNumberArray`.split(' ');
// Move exact existing selector markup into shared presenters; rewrite binding expressions only.
const htmlPath=path.replace('.ts','.html');let html=fs.readFileSync(htmlPath,'utf8').replace(/\r\n/g,'\n');
const cs=html.indexOf('              <div class="md:col-span-2">\n                <label class="mb-2 block text-sm font-semibold text-iris-navy" for="cedentSearch"');
const ce=html.indexOf('\n              <div>\n                <label class="mb-2 block text-sm font-semibold text-iris-navy" for="currencyId"',cs);
const vs=html.indexOf('              <div class="contents" formGroupName="coverageSelection">');const ve=html.indexOf('\n              <div>\n                <label class="mb-2 block text-sm font-semibold text-iris-navy" for="sumInsured"',vs);
if([cs,ce,vs,ve].some(n=>n<0))throw Error('HTML anchors');
let cedent=html.slice(cs,ce).replace('class="md:col-span-2"','class="block" (focusout)="focusOut($event)"');let cov=html.slice(vs,ve).replace(' formGroupName="coverageSelection"','');
const names=new Set([...fields,...methods,'form','hasError']);
const expr=s=>s.replace(/\b[A-Za-z_$][\w$]*\b/g,(w,offset,str)=>names.has(w)&&str[offset-1]!=='.'?`state.${w}`:w);
function bindings(h){return h.replace(/((?:\[[^\]]+\]|\([^)]*\))=")([^"]*)(")/g,(_,a,b,c)=>a+expr(b)+c).replace(/{{([\s\S]*?)}}/g,(_,e)=>'{{'+expr(e)+'}}').replace(/(@(?:else if|if|for)\s*\()([\s\S]*?)(\)\s*\{)/g,(_,a,b,c)=>a+expr(b)+c);}
fs.writeFileSync('src/app/contracts/shared/contract-cedent-selector.html',bindings(cedent));fs.writeFileSync('src/app/contracts/shared/contract-coverage-selector.html',bindings(cov));
html=html.slice(0,vs)+'              <app-contract-coverage-selector class="contents" [state]="references" />\n'+html.slice(ve);
html=html.slice(0,cs)+'              <app-contract-cedent-selector class="md:col-span-2" [state]="references" />\n'+html.slice(ce);
fs.writeFileSync(htmlPath,html);
fs.writeFileSync('src/app/contracts/shared/contract-reference-selectors.ts',`import { CommonModule } from '@angular/common';
import { Component, Input, ViewChild, ElementRef, AfterViewInit, HostListener, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { ContractReferenceState } from './contract-reference-state';
@Component({selector:'app-contract-cedent-selector',standalone:true,imports:[CommonModule,ReactiveFormsModule],templateUrl:'./contract-cedent-selector.html'})
export class ContractCedentSelectorComponent {
 @Input({required:true}) state!:ContractReferenceState;
 private readonly element=inject(ElementRef<HTMLElement>);
 focusOut(event:FocusEvent) { if(!this.element.nativeElement.contains(event.relatedTarget as Node|null))this.state.closeCedentDropdown(); }
 @HostListener('document:pointerdown',['$event']) outside(event:PointerEvent) { if(!this.element.nativeElement.contains(event.target as Node|null))this.state.closeCedentDropdown(); }
}
@Component({selector:'app-contract-coverage-selector',standalone:true,imports:[CommonModule,ReactiveFormsModule],templateUrl:'./contract-coverage-selector.html'})
export class ContractCoverageSelectorComponent implements AfterViewInit {
 @Input({required:true}) state!:ContractReferenceState;
 @ViewChild('coveragePicker') picker?:ElementRef<HTMLElement>;
 ngAfterViewInit(){this.state.coveragePicker=this.picker;}
 @HostListener('document:pointerdown',['$event']) outside(event:PointerEvent) { if(!this.picker?.nativeElement.contains(event.target as Node|null))this.state.closeCoverageDropdown(); }
}
`);
